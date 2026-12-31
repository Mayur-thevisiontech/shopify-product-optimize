import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ENV_PATH = path.resolve(__dirname, "..", ".env");

/**
 * Minimal zero-dependency .env loader.
 * Does not override variables that are already present in process.env.
 *
 * @param {string} [envPath]
 */
export function loadEnvFile(envPath = DEFAULT_ENV_PATH) {
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (Object.prototype.hasOwnProperty.call(process.env, key) && process.env[key] !== "") {
      continue;
    }

    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

/**
 * Normalizes a Shopify store domain (strips protocol/trailing slashes).
 * @param {string} domain
 * @returns {string}
 */
export function normalizeShopDomain(domain) {
  return String(domain || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
}

/**
 * Reads runtime configuration from environment variables.
 * Never logs or exposes access tokens.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env]
 */
export function loadConfig(env = process.env) {
  const port = Number.parseInt(env.PORT || "4000", 10);
  const cacheTtlMs = Number.parseInt(env.CACHE_TTL_MS || "60000", 10);
  const rawMaxProducts = String(env.SHOPIFY_MAX_PRODUCTS || "").trim().toLowerCase();
  const parsedMaxProducts =
    !rawMaxProducts || rawMaxProducts === "all" || rawMaxProducts === "0"
      ? 0
      : Number.parseInt(rawMaxProducts, 10);
  const shopifyMaxProducts =
    Number.isFinite(parsedMaxProducts) && parsedMaxProducts > 0
      ? parsedMaxProducts
      : 0;

  const shopDomain = normalizeShopDomain(env.SHOPIFY_STORE_DOMAIN || "");
  const adminAccessToken = String(env.SHOPIFY_ADMIN_ACCESS_TOKEN || "").trim();
  const apiKey = String(env.SHOPIFY_API_KEY || env.VITE_SHOPIFY_API_KEY || "").trim();
  const apiSecret = String(env.SHOPIFY_API_SECRET || "").trim();
  const apiVersion = String(env.SHOPIFY_API_VERSION || "2025-01").trim();

  const hasDomain = shopDomain.length > 0;
  const hasToken = adminAccessToken.length > 0;
  const singleStoreConfigured = hasDomain && hasToken;
  const multiStoreConfigured = apiKey.length > 0 && apiSecret.length > 0;
  const shopifyConfigured = multiStoreConfigured || singleStoreConfigured;
  const shopifyPartial =
    !multiStoreConfigured &&
    ((hasDomain && !hasToken) || (!hasDomain && hasToken));

  return {
    service: "shopify-seo-compatibility-backend",
    version: "1.0.0",
    port: Number.isFinite(port) && port > 0 ? port : 4000,
    corsOrigin: String(env.CORS_ORIGIN || "*").trim(),
    cacheTtlMs: Number.isFinite(cacheTtlMs) && cacheTtlMs >= 0 ? cacheTtlMs : 60000,
    mode: shopifyConfigured ? "shopify" : "mock",
    shopifyConfigured,
    multiStoreConfigured,
    singleStoreConfigured,
    shopifyPartial,
    shopify: {
      storeDomain: shopDomain,
      adminAccessToken,
      apiKey,
      apiSecret,
      apiVersion: apiVersion || "2025-01",
      maxProducts: shopifyMaxProducts,
    },
  };
}
