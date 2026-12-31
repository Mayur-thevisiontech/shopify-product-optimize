import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { AppError } from "./errors.js";
import { parseListQuery } from "./seo/scorer.js";
import {
  createTokenExchangeClient,
  verifyShopifySessionToken,
} from "./shopify/sessionToken.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STATIC_DIR = path.resolve(__dirname, "../../frontend/dist");
const EMBEDDED_CSP =
  "frame-ancestors https://admin.shopify.com https://*.myshopify.com;";
const APP_BRIDGE_SCRIPT_TAG =
  '<script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>';
const APP_BRIDGE_PLACEHOLDER = "<!--shopify-app-bridge-script-->";

function shouldInjectAppBridge(req) {
  const fetchDest = String(req.get("sec-fetch-dest") || "").toLowerCase();
  const embeddedQuery = String(req.query?.embedded || "");
  return fetchDest === "iframe" || embeddedQuery === "1";
}

function renderSpaHtml(rawHtml, injectAppBridge) {
  if (!injectAppBridge) {
    return rawHtml.replace(APP_BRIDGE_PLACEHOLDER, "");
  }

  // Already contains static synchronous App Bridge script
  if (rawHtml.includes(APP_BRIDGE_SCRIPT_TAG)) {
    return rawHtml.replace(APP_BRIDGE_PLACEHOLDER, "");
  }

  const withoutPlaceholder = rawHtml.replace(APP_BRIDGE_PLACEHOLDER, "");
  // Place App Bridge as the very first <script> tag right after the API key <meta>
  // (or immediately after <head> if no api-key meta exists) so App Bridge v4 passes
  // its synchronous-first-script check without aborting.
  const metaMatch = withoutPlaceholder.match(
    /<meta\s+name=["']shopify-api-key["'][^>]*>/i
  );
  if (metaMatch) {
    const insertAt = metaMatch.index + metaMatch[0].length;
    return (
      withoutPlaceholder.slice(0, insertAt) +
      `\n    ${APP_BRIDGE_SCRIPT_TAG}` +
      withoutPlaceholder.slice(insertAt)
    );
  }
  return withoutPlaceholder.replace(
    /<head([^>]*)>/i,
    `<head$1>\n    ${APP_BRIDGE_SCRIPT_TAG}`
  );
}

function resolveCorsOrigin(configOrigin, requestOrigin) {
  if (!configOrigin || configOrigin === "*") return "*";
  const allowlist = configOrigin
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (requestOrigin && allowlist.includes(requestOrigin)) {
    return requestOrigin;
  }
  return allowlist[0] || "*";
}

function shouldRefresh(query) {
  return String(query?.refresh || "").toLowerCase() === "true";
}

/**
 * Builds the Express application matching docs/api-contract.md.
 * Serves frontend/dist as a single-origin app when available so the entire
 * app runs inside the Shopify Admin iframe over one HTTPS tunnel.
 *
 * @param {object} deps
 * @param {object} deps.config
 * @param {object} deps.catalogService
 * @param {string|null} [deps.staticDir]
 */
export function createApp({
  config,
  catalogService,
  staticDir = DEFAULT_STATIC_DIR,
  tokenExchangeClient = null,
}) {
  const app = express();
  app.disable("x-powered-by");

  const exchangeClient =
    tokenExchangeClient ||
    (config.multiStoreConfigured
      ? createTokenExchangeClient({
          apiKey: config.shopify.apiKey,
          apiSecret: config.shopify.apiSecret,
        })
      : null);

  async function resolveRequestStoreContext(req, { optional = false } = {}) {
    if (catalogService.mode !== "shopify") {
      return null;
    }

    const authHeader = String(req.get("authorization") || "").trim();
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (bearerMatch?.[1]) {
      if (!config.multiStoreConfigured || !exchangeClient) {
        return null;
      }
      const sessionToken = bearerMatch[1].trim();
      const { shopDomain } = verifyShopifySessionToken(sessionToken, {
        apiKey: config.shopify.apiKey,
        apiSecret: config.shopify.apiSecret,
      });
      const adminAccessToken = await exchangeClient.getAccessToken({
        shopDomain,
        sessionToken,
      });
      return { storeDomain: shopDomain, adminAccessToken };
    }

    if (config.singleStoreConfigured || !config.multiStoreConfigured) {
      return null;
    }

    if (optional) {
      return null;
    }

    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Shopify session token is required. Open OptiProduct from Shopify Admin."
    );
  }

  // Security & CORS headers on ALL responses (HTML, static assets, and API)
  app.use((req, res, next) => {
    res.removeHeader("X-Frame-Options");
    res.setHeader("Content-Security-Policy", EMBEDDED_CSP);

    const allowedOrigin = resolveCorsOrigin(
      config.corsOrigin,
      req.headers.origin
    );
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    if (allowedOrigin !== "*") {
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET, PATCH, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization");

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", async (req, res, next) => {
    try {
      const storeContext = await resolveRequestStoreContext(req, {
        optional: true,
      });
      const storeDomain =
        catalogService.mode === "shopify"
          ? storeContext?.storeDomain ||
            config.shopify?.storeDomain ||
            config.shopifyStoreDomain ||
            null
          : null;

      let access;
      if (
        catalogService.mode === "shopify" &&
        !storeContext &&
        config.multiStoreConfigured &&
        !config.singleStoreConfigured
      ) {
        access = {
          grantedScopes: [],
          canWriteProducts: true,
          canWriteFiles: true,
        };
      } else {
        access =
          typeof catalogService.getAccessInfo === "function"
            ? await catalogService.getAccessInfo({
                refresh: shouldRefresh(req.query),
                allowFallback: true,
                storeContext,
              })
            : {
                grantedScopes:
                  catalogService.mode === "mock"
                    ? ["read_products", "write_products", "write_files"]
                    : [],
                canWriteProducts: catalogService.mode === "mock",
                canWriteFiles: catalogService.mode === "mock",
              };
      }

      res.json({
        status: "ok",
        service: config.service,
        version: config.version,
        mode: catalogService.mode,
        shopifyConfigured: Boolean(config.shopifyConfigured),
        multiStore: Boolean(config.multiStoreConfigured),
        storeDomain,
        canWriteProducts: Boolean(access.canWriteProducts),
        canWriteFiles: Boolean(access.canWriteFiles),
        grantedScopes: Array.isArray(access.grantedScopes)
          ? access.grantedScopes
          : [],
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/seo/summary", async (req, res, next) => {
    try {
      const storeContext = await resolveRequestStoreContext(req);
      const summary = await catalogService.getSummary({
        refresh: shouldRefresh(req.query),
        storeContext,
      });
      res.json(summary);
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/products/seo", async (req, res, next) => {
    try {
      const storeContext = await resolveRequestStoreContext(req);
      const parsed = parseListQuery(req.query);
      if (parsed.error) {
        throw new AppError(400, "BAD_REQUEST", parsed.error);
      }
      const result = await catalogService.listProductsSeo({
        filters: parsed.filters,
        page: parsed.page,
        limit: parsed.limit,
        refresh: shouldRefresh(req.query),
        storeContext,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/products/seo/bulk-update", async (req, res, next) => {
    try {
      const storeContext = await resolveRequestStoreContext(req);
      const result = await catalogService.bulkUpdateProductSeo(req.body, {
        refresh: shouldRefresh(req.query),
        storeContext,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/products/:id/seo", async (req, res, next) => {
    try {
      const storeContext = await resolveRequestStoreContext(req);
      const detail = await catalogService.getProductSeoById(req.params.id, {
        refresh: shouldRefresh(req.query),
        storeContext,
      });
      res.json(detail);
    } catch (err) {
      next(err);
    }
  });

  app.patch("/api/products/:id/seo", async (req, res, next) => {
    try {
      const storeContext = await resolveRequestStoreContext(req);
      const updated = await catalogService.updateProductSeo(
        req.params.id,
        req.body,
        { refresh: shouldRefresh(req.query), storeContext }
      );
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // Always return JSON 404 for unknown /api/* routes (never SPA HTML)
  app.use("/api", (req, res) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: `Route '${req.method} ${req.originalUrl.split("?")[0]}' was not found.`,
        details: null,
      },
    });
  });

  // Single-origin static serving + conditional server-side App Bridge v4 injection.
  // App Bridge v4 rejects dynamic createElement injection and redirects top-level
  // non-embedded tabs back to admin.shopify.com (infinite reload loop). Injecting the
  // literal synchronous first <script> ONLY on Sec-Fetch-Dest: iframe or ?embedded=1
  // satisfies both standalone and embedded Shopify Admin launches cleanly.
  const resolvedStaticDir = staticDir ? path.resolve(staticDir) : null;
  if (resolvedStaticDir && fs.existsSync(resolvedStaticDir)) {
    const indexHtmlPath = path.join(resolvedStaticDir, "index.html");
    const hasIndexHtml = fs.existsSync(indexHtmlPath);

    const serveSpaHtml = (req, res) => {
      const rawHtml = fs.readFileSync(indexHtmlPath, "utf8");
      const html = renderSpaHtml(rawHtml, shouldInjectAppBridge(req));
      res.setHeader("Cache-Control", "no-store");
      res.append("Vary", "Sec-Fetch-Dest");
      res.type("html").send(html);
    };

    if (hasIndexHtml) {
      app.use((req, res, next) => {
        if (
          (req.method === "GET" || req.method === "HEAD") &&
          (req.path === "/" || req.path === "/index.html")
        ) {
          serveSpaHtml(req, res);
          return;
        }
        next();
      });
    }

    app.use(express.static(resolvedStaticDir, { index: false }));

    if (hasIndexHtml) {
      app.use((req, res, next) => {
        if (req.method === "GET" || req.method === "HEAD") {
          serveSpaHtml(req, res);
          return;
        }
        next();
      });
    }
  }

  // 404 fallback for remaining non-API routes (e.g. missing frontend/dist)
  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: `Route '${req.method} ${req.path}' was not found.`,
        details: null,
      },
    });
  });

  // Centralized error handler
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          details: err.details ?? null,
        },
      });
      return;
    }

    if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
      res.status(400).json({
        error: {
          code: "BAD_REQUEST",
          message: "Request body contains invalid JSON.",
          details: null,
        },
      });
      return;
    }

    if (err?.type === "entity.too.large") {
      res.status(400).json({
        error: {
          code: "BAD_REQUEST",
          message: "Request body exceeds the 2mb size limit.",
          details: null,
        },
      });
      return;
    }

    res.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred.",
        details: null,
      },
    });
  });

  return app;
}
