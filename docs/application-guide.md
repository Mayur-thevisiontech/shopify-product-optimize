# Shopify Product SEO Compatibility App — Complete Application Guide

**App Name:** Catalog SEO Check (Shopify Product SEO Compatibility App)  
**Version:** `1.0.0`  
**API Contract:** [`docs/api-contract.md`](./api-contract.md)  
**Partner Install Steps:** [`docs/shopify-partner-install-guide.md`](./shopify-partner-install-guide.md)  
**Mode:** Strictly **read-only** (audits products; never modifies live store data)

---

## 1. What This Application Does (Simple Overview)

Think of this app as a fast SEO health scanner for your Shopify product catalog. It reads every product and answers three clear questions:

1. **Is the product title SEO-friendly?**  
   Checks that a title exists, sits in the `30–60` character sweet spot, avoids ALL-CAPS shouting, and avoids spammy words or repeated keywords.
2. **Is the product description healthy?**  
   Checks that the description has real readable copy (`>= 150` characters after stripping HTML), clean structure (paragraphs/lists/headings instead of a giant wall of text), and no placeholder text (`TBD`, `lorem ipsum`) or unsafe `<script>`/`<style>` tags.
3. **Do product images have good alt text?**  
   Audits every image on each product, counts present vs. missing alt tags, flags weak filename-like alt text (like `IMG_4821.jpg` or `product`), and gives a clear fix hint per missing image.

Every product receives a **0–100 SEO score**, an overall status (**Pass**, **Warning**, or **Fail**), and an actionable fix plan.

---

## 2. Architecture & How It Runs

```text
+-----------------------------------+          +----------------------------------------+
|  Frontend (React 18 + Vite 5)     |  /api/*  |  Backend (Node.js + Express 5)         |
|  http://localhost:5173            | -------> |  http://localhost:4000                 |
|                                   |  (proxy) |                                        |
|  • KPI summary & health bar       |          |  • /api/health                         |
|  • Search, status & issue filters |          |  • /api/seo/summary                    |
|  • Sortable table / mobile cards  |          |  • /api/products/seo                   |
|  • Detail drawer + SERP preview   |          |  • /api/products/:id/seo               |
|  • CSV export & demo fallback     |          |  • Pure SEO scorer (0-100)             |
+-----------------------------------+          +------------------+---------------------+
                                                                  |
                                        +-------------------------+-------------------------+
                                        |                                                   |
                                        v (no Shopify env vars)                             v (env vars set)
                          +---------------------------+                     +-------------------------------+
                          |  Local Mock / Demo Mode   |                     |  Shopify Admin GraphQL API    |
                          |  12 realistic products    |                     |  (read_products scope only)   |
                          |  all 12 issue types       |                     |  paginated + 60s TTL cache    |
                          +---------------------------+                     +-------------------------------+
```

- **Zero-setup demo mode:** Runs immediately without Shopify credentials in both backend and frontend.
- **Seamless live mode:** Add `SHOPIFY_STORE_DOMAIN` + `SHOPIFY_ADMIN_ACCESS_TOKEN` to `backend/.env` and restart the backend — the frontend automatically displays real store data.

---

## 3. Project Folder Structure

```text
E:\All Antigravity practice\Shopify app development\
├── docs/
│   ├── api-contract.md                  # Shared REST API contract (v1.0.0) & JSON schemas
│   ├── shopify-partner-install-guide.md # Step-by-step Partner dev store installation guide
│   └── application-guide.md             # This complete guide
├── backend/                             # Express 5 REST API & SEO scoring engine
│   ├── .env.example                     # Safe template for env vars (no secrets)
│   ├── package.json                     # start / dev / test scripts
│   ├── README.md                        # Backend quick start
│   ├── src/
│   │   ├── server.js                    # HTTP entrypoint & graceful shutdown
│   │   ├── app.js                       # Express app, CORS, routes & error envelope
│   │   ├── config.js                    # Safe .env loader & mock/shopify mode detection
│   │   ├── errors.js                    # Structured AppError class
│   │   ├── seo/
│   │   │   └── scorer.js                # Title/description/alt scorer, summary & filters
│   │   ├── data/
│   │   │   └── mockProducts.js          # 12 demo products covering every issue type
│   │   ├── shopify/
│   │   │   └── graphqlClient.js         # Read-only paginated Shopify Admin GraphQL client
│   │   └── services/
│   │       └── productCatalogService.js # Switches mock/shopify + TTL cache (?refresh=true)
│   └── test/
│       ├── scorer.test.js               # Unit tests for all scoring rules & edge cases
│       ├── graphqlClient.test.js        # Unit tests for GraphQL pagination & error handling
│       └── api.test.js                  # Integration tests for all 4 REST endpoints
└── frontend/                            # React 18 + Vite 5 Shopify Admin-style UI
    ├── .env.example                     # Optional frontend env overrides
    ├── package.json                     # dev / build / preview scripts
    ├── vite.config.js                   # Dev server (:5173) + /api proxy (:4000)
    ├── README.md                        # Frontend quick start
    ├── dist/                            # Pre-built production static assets
    └── src/
        ├── App.jsx                      # Main dashboard state, filters & drawer wiring
        ├── main.jsx                     # React root mount
        ├── services/seoApi.js           # API client aligned with docs/api-contract.md
        ├── data/mockProducts.js         # Local demo fallback when backend is offline
        ├── utils/seoRules.js            # Client-side preview scoring & helpers
        ├── utils/productArt.jsx         # Clean product thumbnail art helpers
        ├── styles/                      # Design tokens & responsive global CSS
        └── components/
            ├── TopBar.jsx               # Header & data source/demo badge
            ├── KpiSummary.jsx           # KPI cards, health bar & clickable issue filters
            ├── FilterBar.jsx            # Tabs, search, issue/vendor filters & active chips
            ├── ProductTable.jsx         # Sortable desktop table & mobile card list
            ├── ProductDrawer.jsx        # Inspector drawer, SERP preview & fix plan copy
            ├── StatusBadge.jsx          # Pass / Warning / Fail visual pills
            ├── SmartImage.jsx           # Resilient product image preview component
            └── Toast.jsx                # Copy/export feedback notifications
```

---

## 4. Detailed SEO Scoring Rules (0–100 Points)

Each product is scored deterministically out of **100 points**:

| Check | Max Points | Pass Criteria |
| --- | :---: | --- |
| **Title Compatibility** | `35` | Present, `30–60` characters, clean casing (no ALL-CAPS shouting; common acronyms like `LED`, `USB`, `BPA`, `IPX` allowed), no spammy punctuation/phrases or heavy word repetition. |
| **Description Health** | `35` | Non-empty readable text after stripping HTML, length `>= 150` characters, clean structure (semantic `<p>`/`<ul>`/`<h*>` tags or readable copy), no placeholder text, no unbalanced tags, no `<script>`/`<style>`, no excessive inline styles. |
| **Image Alt-Tag Coverage** | `30` | At least 1 image, 100% descriptive alt text present (`Math.round((presentCount / totalCount) * 30)` minus penalty for weak filename/generic alt text). |

### Overall Product Status Derivation
- **`fail`** — score `< 50`, **or** any critical check fails (`title_missing`, `description_missing`, or `alt_missing_all`).
- **`pass`** — score `>= 80` **and** all three checks have status `pass`.
- **`warning`** — all remaining cases (partial alt coverage, short/long title, short description, structure issues, low-quality alt text, or zero images).

### Complete Issue Code Reference

| Issue Code | Category | Severity | Meaning |
| --- | --- | --- | --- |
| `title_missing` | `title` | `fail` | Title is empty or whitespace only. |
| `title_too_short` | `title` | `warning` | Length `< 30` chars (`-12` pts). |
| `title_too_long` | `title` | `warning` | Length `> 60` chars (`-10` pts). |
| `title_excessive_caps` | `title` | `warning` | Excessive uppercase letters or multiple non-acronym ALL-CAPS words (`-8` pts). |
| `title_spam` | `title` | `warning` | Excess punctuation (`!!!`, `$$$`), promo hype (`BUY NOW`), or repeated words (`-10` pts). |
| `description_missing` | `description` | `fail` | Empty or tag-only description. |
| `description_too_short` | `description` | `warning` | Plain text length `< 150` chars (`-14` pts). |
| `description_poor_structure` | `description` | `warning` | Wall of text (`>= 400` chars unformatted), placeholder copy, unbalanced HTML, inline style overuse, or `<script>`/`<style>` (`-8` to `-10` pts). |
| `images_missing` | `images` | `warning` | Product has `0` images uploaded (`0/30` pts). |
| `alt_missing_all` | `images` | `fail` | Product has images and none have alt text (`0/30` pts). |
| `alt_missing_some` | `images` | `warning` | Some (not all) images are missing alt text. |
| `alt_low_quality` | `images` | `warning` | Alt text looks like a filename (`IMG_4821.jpg`) or generic word (`image`, `product`) (`-2` pts each, up to `-6`). |

---

## 5. Using the Dashboard (Frontend Features)

1. **KPI Summary Bar:** View average SEO score, pass/warning/fail product counts, catalog health bar, and total missing image alt tags across your catalog. Click issue tags to filter instantly.
2. **Search & Filters:**
   - Status tabs: **All**, **Failing**, **Warnings**, **Passing**
   - Search bar: matches product title, handle, SKU, vendor, or issue text
   - Dropdown filters: issue type, vendor, and quick **Missing alt** toggle
   - Active filter chips you can clear individually
3. **Product List (Desktop Table & Mobile Cards):** Sort by title, overall SEO score (default: worst first), title check, description health, image alt coverage %, or last updated date.
4. **Product Detail Drawer:** Click any product to inspect:
   - Previous/Next keyboard navigation across products
   - Live title length/quality test editor + **Google SERP snippet preview**
   - Rendered vs. raw HTML description viewer
   - Per-image alt-tag gallery showing every image missing or weak alt text with suggested copy
   - One-click **Copy fix plan**
5. **CSV Export:** Export the currently filtered product audit straight to CSV from the browser.

*(Note: In-drawer edits and suggestions are local previews only — this app never writes back to Shopify.)*

---

## 6. REST API Quick Reference

Default base URL: `http://localhost:4000` (see full JSON schemas in [`docs/api-contract.md`](./api-contract.md)).

| Endpoint | Purpose | Key Query Params |
| --- | --- | --- |
| `GET /api/health` | Service status, active mode (`mock` \| `shopify`), and whether Shopify is configured (never exposes tokens). | — |
| `GET /api/seo/summary` | Catalog KPI totals, average score, status counts, image alt coverage, and ranked `topIssues`. | `refresh=true` |
| `GET /api/products/seo` | Filtered, sorted, paginated list of `ProductSeoReport` objects. | `search`, `status` (comma-separated), `issue` (exact code or alias: `title`, `description`, `alt`, `images`), `sort` (`score_asc`, `score_desc`, `title_asc`, `title_desc`, `updated_desc`), `page`, `limit`, `refresh=true` |
| `GET /api/products/:id/seo` | Single product full SEO report including `descriptionHtml`, `descriptionText`, per-image alt audit, and recommendations. Accepts short `id` or URL-encoded `shopifyId`. | `refresh=true` |

---

## 7. How to Run the Entire App

### Option 1: Demo / Mock Mode (No Shopify Account Needed)

Open **two PowerShell terminals**:

**Terminal 1 — Backend API (`http://localhost:4000`):**
```powershell
cd "E:\All Antigravity practice\Shopify app development\backend"
npm install
npm start
```

**Terminal 2 — Frontend UI (`http://localhost:5173`):**
```powershell
cd "E:\All Antigravity practice\Shopify app development\frontend"
npm install
npm run dev
```

Open **`http://localhost:5173`**. You will see the 12-product demo catalog immediately (4 passing, 5 warning, 3 failing; average score `74`; 9 of 25 images missing alt text).

### Option 2: Live Shopify Development Store Mode

Follow [`docs/shopify-partner-install-guide.md`](./shopify-partner-install-guide.md) to create the app with **`read_products`** scope, populate `backend/.env`, and restart the backend. Confirm live mode via:

```powershell
Invoke-RestMethod "http://localhost:4000/api/health"
# Expect: mode = "shopify", shopifyConfigured = true
```

### Run Tests & Production Build

```powershell
# Backend unit & API tests
cd "E:\All Antigravity practice\Shopify app development\backend"
npm test

# Frontend production build
cd "E:\All Antigravity practice\Shopify app development\frontend"
npm run build
```

---

## 8. Current Build & Verification Status

| Component | Status | Verification |
| --- | --- | --- |
| API Contract (`docs/api-contract.md`) | Done (`v1.0.0`) | Shared and aligned with frontend |
| Backend (`backend/`) | Done | **32/32 tests passing** (`node --test`, 7 suites); mock smoke test verified (`mode: "mock"`, 12 products, avg score `74`) |
| Frontend (`frontend/`) | Built (`dist/` present) | React 18 + Vite 5 build output exists; aligns with `/api` proxy & `docs/api-contract.md` |
| Live Shopify Connection | Pending user credentials | Not connected yet — follow [`shopify-partner-install-guide.md`](./shopify-partner-install-guide.md) |

---

## 9. Security, Limitations & Next Steps

- **Strictly Read-Only:** Only uses the `read_products` GraphQL scope; zero store mutations exist anywhere in the codebase.
- **No Secrets in Repo:** Keep real tokens strictly in local `backend/.env` (untracked) or Munder Difflin **Integrations → Keys and secrets**.
- **Product Limit:** Live GraphQL fetches up to `SHOPIFY_MAX_PRODUCTS` (default `250`, paginated in batches of `50`, with `images(first: 50)` per product) and caches results in memory for `60s`.
- **Natural Future Enhancements (if needed):**
  - Full embedded Shopify Admin app wrapper (App Bridge + OAuth session tokens) via Shopify CLI.
  - Optional write-back flow (only with explicit merchant approval & `write_products` scope) to apply edited titles, descriptions, and image alt tags straight to Shopify.
  - Automated scheduled audits / webhook sync on `products/update`.
