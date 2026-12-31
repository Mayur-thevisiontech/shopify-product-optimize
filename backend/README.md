# Shopify Product SEO Compatibility Backend

Read-only Node.js + Express REST API that evaluates Shopify product SEO compatibility across:

1. **Product Title** (35 pts): presence, optimal length `30–60` chars, no excessive caps, no spam wording/punctuation/repetition.
2. **Product Description** (35 pts): non-empty plain text, length `>= 150` chars, clean HTML/text structure, no placeholder or disallowed tags.
3. **Image Alt-Tags** (30 pts): per-image alt text presence, coverage ratio, low-quality/filename alt detection, and fix hints.

The full API contract lives at [`../docs/api-contract.md`](../docs/api-contract.md).

## Quick Start (Mock / Demo Mode)

No Shopify credentials are required. When `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_ADMIN_ACCESS_TOKEN` are unset, the server runs automatically in **mock mode** with a 12-product demo dataset.

```bash
cd backend
npm install
npm start
```

The API starts at `http://localhost:4000`.

Quick checks:

- `GET http://localhost:4000/api/health`
- `GET http://localhost:4000/api/seo/summary`
- `GET http://localhost:4000/api/products/seo`
- `GET http://localhost:4000/api/products/prod_1005/seo`

## Live Shopify Mode (Read-Only)

Copy `.env.example` to `.env` and fill in your read-only Admin API token:

```bash
cp .env.example .env
```

Required variables:

- `SHOPIFY_STORE_DOMAIN` (e.g. `your-store.myshopify.com`)
- `SHOPIFY_ADMIN_ACCESS_TOKEN` (requires `read_products` scope only)

Optional variables:

- `PORT` (default `4000`)
- `CORS_ORIGIN` (default `*`, or comma-separated origins)
- `SHOPIFY_API_VERSION` (default `2025-01`)
- `SHOPIFY_MAX_PRODUCTS` (default `250`)
- `CACHE_TTL_MS` (default `60000`)

Never commit `.env` or real secrets.

## Scripts

- `npm start` — run the server
- `npm run dev` — run with `node --watch`
- `npm test` — run unit and API integration tests (`node --test`)
