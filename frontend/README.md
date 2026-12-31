# Catalog SEO Check — Frontend

Responsive Shopify Admin-style React/Vite frontend for auditing product SEO compatibility across three checks:

1. **Product Title Compatibility (0–35 pts):** checks length (30–60 char sweet spot), excessive caps, and promotional/spam signals, with an interactive title rewrite preview and Google SERP preview.
2. **Description Health (0–35 pts):** checks whether description copy is working cleanly (`>= 150` chars), word/character counts, clean HTML structure (`<p>`, `<h2>`/`<h3>`, `<ul>`), nested `<h1>` or inline paste artifacts, and rendered/HTML preview toggle.
3. **Image Alt-Tag Coverage (0–30 pts):** audits every product image for missing, filename-like/weak, or valid alt text, with inline preview editing and suggested alt-text fill.

Aligned with `../docs/api-contract.md` (`v1.0.0`). Read-only — never mutates live Shopify store data.

## Run Locally

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

- **With Backend Running:** Start the backend server on `http://localhost:4000` (Vite proxies `/api` to `http://localhost:4000` automatically).
- **Without Backend / Shopify Credentials:** Automatically falls back to realistic local demo data (`Demo mode` badge in top bar) with zero setup required.

## Environment Variables (Optional)

Copy `.env.example` to `.env.local` to customize:

- `VITE_API_BASE_URL` — explicit backend origin (leave blank to use the Vite `/api` proxy).
- `VITE_DEV_PROXY_TARGET` — dev proxy target (default `http://localhost:4000`).
- `VITE_USE_MOCK_DATA` — set to `true` to force local demo mode.

## Production Build

```bash
npm run build
npm run preview
```

## Key Features

- **Summary KPI Bar:** Average SEO score, passing/warning/failing counts, missing alt-tag count across all images, segmented catalog health bar, and clickable issue-type filters.
- **Search & Filter Controls:** Status tabs (`All`, `Failing`, `Warnings`, `Passing`), full-text search (title, handle, SKU, vendor, issue text), issue-type selector, vendor filter, quick `Missing alt` toggle, and removable active filter chips.
- **Sortable Product Table (Desktop) / Responsive Card List (Mobile):** Sort by product title, overall SEO score, title check status, description health, image alt coverage %, or updated timestamp.
- **Product Detail Drawer:** Slide-over inspector with prev/next keyboard navigation, live title test editor, SERP snippet preview, rendered/HTML description viewer, image alt-tag gallery with editable suggestions, and one-click `Copy fix plan`.
- **CSV Export:** Exports the currently filtered audit table directly from the browser.
