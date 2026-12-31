import crypto from "node:crypto";
import { AppError } from "../errors.js";

const MYSHOPIFY_DOMAIN_RE = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i;
const DEFAULT_OFFLINE_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function decodeBase64UrlJson(segment, label) {
  try {
    const text = Buffer.from(segment, "base64url").toString("utf8");
    return JSON.parse(text);
  } catch {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      `Invalid Shopify session token (${label}).`
    );
  }
}

/**
 * Verifies a Shopify App Bridge v4 HS256 session JWT and extracts the verified
 * `.myshopify.com` store domain from its `dest` claim.
 *
 * @param {string} token
 * @param {object} options
 * @param {string} options.apiKey
 * @param {string} options.apiSecret
 * @param {() => number} [options.nowSecFn]
 * @param {number} [options.clockToleranceSec=10]
 * @returns {{ shopDomain: string, payload: object }}
 */
export function verifyShopifySessionToken(
  token,
  {
    apiKey,
    apiSecret,
    nowSecFn = () => Math.floor(Date.now() / 1000),
    clockToleranceSec = 10,
  }
) {
  const raw = String(token || "").trim();
  const parts = raw.split(".");
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Invalid or missing Shopify session token."
    );
  }

  if (!apiKey || !apiSecret) {
    throw new AppError(
      500,
      "SHOPIFY_CONFIG_ERROR",
      "SHOPIFY_API_KEY and SHOPIFY_API_SECRET are required to verify Shopify session tokens."
    );
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson(headerB64, "header");
  if (header?.alg !== "HS256") {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Unsupported Shopify session token algorithm."
    );
  }

  const expectedSig = crypto
    .createHmac("sha256", apiSecret)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  let actualSig;
  try {
    actualSig = Buffer.from(signatureB64, "base64url");
  } catch {
    throw new AppError(401, "UNAUTHORIZED", "Invalid session token signature.");
  }

  if (
    actualSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(actualSig, expectedSig)
  ) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Shopify session token signature verification failed."
    );
  }

  const payload = decodeBase64UrlJson(payloadB64, "payload");
  if (payload?.aud !== apiKey) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Shopify session token audience does not match this app."
    );
  }

  const nowSec = nowSecFn();
  if (
    typeof payload?.exp !== "number" ||
    nowSec > payload.exp + clockToleranceSec
  ) {
    throw new AppError(401, "UNAUTHORIZED", "Shopify session token expired.");
  }
  if (
    payload?.nbf !== undefined &&
    (typeof payload.nbf !== "number" ||
      nowSec + clockToleranceSec < payload.nbf)
  ) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Shopify session token is not yet valid."
    );
  }

  let shopDomain = "";
  try {
    const destUrl = new URL(String(payload?.dest || ""));
    shopDomain = destUrl.hostname.toLowerCase();
  } catch {
    shopDomain = "";
  }

  if (!MYSHOPIFY_DOMAIN_RE.test(shopDomain)) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Shopify session token does not contain a valid store domain."
    );
  }

  return { shopDomain, payload };
}

/**
 * Exchanges App Bridge v4 session tokens (`id_token`) for per-store Admin API
 * offline access tokens and caches them in memory per `.myshopify.com` store.
 *
 * @param {object} options
 * @param {string} options.apiKey
 * @param {string} options.apiSecret
 * @param {typeof fetch} [options.fetchImpl=globalThis.fetch]
 * @param {() => number} [options.nowMsFn=Date.now]
 * @param {number} [options.timeoutMs=15000]
 */
export function createTokenExchangeClient({
  apiKey,
  apiSecret,
  fetchImpl = globalThis.fetch,
  nowMsFn = Date.now,
  timeoutMs = 15000,
}) {
  const tokenCache = new Map();

  async function getAccessToken({ shopDomain, sessionToken }) {
    const cleanDomain = String(shopDomain || "").trim().toLowerCase();
    if (!MYSHOPIFY_DOMAIN_RE.test(cleanDomain)) {
      throw new AppError(400, "BAD_REQUEST", "Invalid Shopify store domain.");
    }

    const nowMs = nowMsFn();
    const cached = tokenCache.get(cleanDomain);
    if (cached && cached.expiresAtMs - nowMs > 60_000) {
      return cached.accessToken;
    }

    if (typeof fetchImpl !== "function") {
      throw new AppError(
        500,
        "INTERNAL_ERROR",
        "No fetch implementation available for Shopify token exchange."
      );
    }

    const body = new URLSearchParams({
      client_id: apiKey,
      client_secret: apiSecret,
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      subject_token: sessionToken,
      subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
      requested_token_type:
        "urn:shopify:params:oauth:token-type:offline-access-token",
      expiring: "1",
    });

    let response;
    try {
      response = await fetchImpl(
        `https://${cleanDomain}/admin/oauth/access_token`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          body: body.toString(),
          signal: AbortSignal.timeout(timeoutMs),
        }
      );
    } catch (err) {
      throw new AppError(
        502,
        "SHOPIFY_AUTH_ERROR",
        `Failed to exchange Shopify session token for ${cleanDomain}: ${err.message}`
      );
    }

    if (!response.ok) {
      let detail = "";
      try {
        const errJson = await response.json();
        detail = errJson?.error_description || errJson?.error || "";
      } catch {
        // Ignore non-JSON error body
      }
      throw new AppError(
        502,
        "SHOPIFY_AUTH_ERROR",
        `Shopify token exchange failed for ${cleanDomain} (HTTP ${response.status})${detail ? `: ${detail}` : "."}`
      );
    }

    const data = await response.json();
    const accessToken = String(data?.access_token || "").trim();
    if (!accessToken) {
      throw new AppError(
        502,
        "SHOPIFY_AUTH_ERROR",
        `Shopify token exchange for ${cleanDomain} did not return an access_token.`
      );
    }

    if (typeof data?.scope === "string") {
      const granted = data.scope
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const hasReadProducts =
        granted.includes("read_products") || granted.includes("write_products");
      if (!hasReadProducts) {
        throw new AppError(
          403,
          "MISSING_SCOPE",
          `Shopify token for ${cleanDomain} is missing 'read_products' (granted: ${granted.join(", ") || "none"}). Release scopes in Shopify Dev Dashboard and reinstall the app.`
        );
      }
    }

    const expiresInSec = Number(data?.expires_in);
    const expiresAtMs =
      Number.isFinite(expiresInSec) && expiresInSec > 0
        ? nowMs + expiresInSec * 1000
        : nowMs + DEFAULT_OFFLINE_CACHE_TTL_MS;

    tokenCache.set(cleanDomain, { accessToken, expiresAtMs });
    return accessToken;
  }

  function invalidateToken(shopDomain) {
    tokenCache.delete(String(shopDomain || "").trim().toLowerCase());
  }

  return {
    getAccessToken,
    invalidateToken,
  };
}
