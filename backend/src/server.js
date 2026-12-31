import { createApp } from "./app.js";
import { loadConfig, loadEnvFile } from "./config.js";
import { createProductCatalogService } from "./services/productCatalogService.js";

loadEnvFile();
const config = loadConfig();

if (config.shopifyPartial) {
  console.warn(
    "[warn] Partial Shopify configuration detected. Set SHOPIFY_API_KEY + SHOPIFY_API_SECRET (multi-store) or SHOPIFY_STORE_DOMAIN + SHOPIFY_ADMIN_ACCESS_TOKEN (single-store) to enable live mode. Falling back to mock mode."
  );
}

const catalogService = createProductCatalogService({ config });
const app = createApp({ config, catalogService });

const server = app.listen(config.port, () => {
  console.log(
    `[${config.service}] listening on http://localhost:${config.port} (mode=${catalogService.mode})`
  );
});

function shutdown(signal) {
  console.log(`[${config.service}] received ${signal}, shutting down...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
