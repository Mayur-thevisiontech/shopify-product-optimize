# OptiProduct — Embedded Shopify Admin Guide

This guide switches **OptiProduct** so clicking **Apps → OptiProduct** opens the Polaris SEO audit dashboard **inside Shopify Admin** (single-origin HTTPS iframe served through `shopify app dev`) instead of opening a separate `http://localhost:5173` tab.

> **Read-only & zero secrets:** `shopify.app.toml` contains **only** the public Client ID (`08edd74c3cf3daf5600000850f24eadc`) and `read_products` scope. Your Admin API token stays strictly in local gitignored `backend/.env`.

---

## How Single-Origin Embedded Mode Works

```text
Shopify Admin (https://admin.shopify.com/store/design-test-amar-joshi)
  └── iframe -> https://<shopify-cli-tunnel-url>
                   └── backend/src/server.js (Express 5)
                         ├── /         -> frontend/dist/index.html (Polaris UI)
                         ├── /assets/* -> frontend/dist/assets/*
                         └── /api/*    -> Read-only SEO API (Shopify GraphQL)
```

Every response sends:
- `Content-Security-Policy: frame-ancestors https://admin.shopify.com https://*.myshopify.com;`
- No `X-Frame-Options` header

---

## Step 1 — Enable Embedded Mode in Shopify Dev Dashboard

1. Open [Shopify Partners](https://partners.shopify.com) → **Dev Dashboard** → **Apps** → **OptiProduct**.
2. Open your app's **Versions** / **Configuration** settings.
3. Turn **Embed app in Shopify admin** **ON**.
4. Confirm **`read_products`** is included in **Access – Scopes**.
5. Save / **Release** the updated version if prompted.

*(Note: `shopify app dev` updates the dev tunnel App URL and Redirect URL automatically once `automatically_update_urls_on_dev = true` is set in `shopify.app.toml`.)*

---

## Step 2 — Sign In to Shopify CLI (Once, in Your Own Terminal)

`shopify` CLI `v5.2.10` is already installed on this computer. Run:

```powershell
cd "E:\All Antigravity practice\Shopify app development"
shopify auth login
```

Complete the browser sign-in using your Shopify Partner account. Never paste tokens or secrets in chat.

---

## Step 3 — Start OptiProduct Embedded via `shopify app dev`

Before running `shopify app dev`, stop any standalone local server already holding port `4000` (if running). Then run:

```powershell
cd "E:\All Antigravity practice\Shopify app development"
shopify app dev --store design-test-amar-joshi.myshopify.com
```

What happens automatically (`shopify.web.toml`):
1. Runs `predev`: `npm --prefix frontend run build` (builds `frontend/dist`).
2. Runs `dev`: `npm --prefix backend start` (serves both `frontend/dist` and `/api/*` on the port assigned by Shopify CLI).
3. Opens an HTTPS tunnel and points **OptiProduct**'s dev URL to it.
4. Prints a preview link — press **`P`** or open **Shopify Admin → Apps → OptiProduct**.

The Polaris dashboard should now load **inside the Shopify Admin frame** with your real store products (`design-test-amar-joshi.myshopify.com`).

---

## Notes & Troubleshooting

- **24-hour token TTL:** The current read-only `client_credentials` token in local `backend/.env` expires after **24 hours** (`expires_in=86399`). If `/api/seo/summary` later returns `HTTP 401`, refresh the token into `backend/.env` (and rotate your Client Secret if it was ever shared in chat).
- **Frontend changes:** If you edit `frontend/`, rebuild `frontend/dist` (`npm --prefix frontend run build`) or restart `shopify app dev`.
- **Validate config anytime (no deploy):**
  ```powershell
  shopify app config validate
  ```
- **API health check:** `GET /api/health` returns `mode: "shopify"`, `shopifyConfigured: true`, and `storeDomain: "design-test-amar-joshi.myshopify.com"` (never any token or secret).
- **Do not run `shopify app deploy` unless you intend to release a production config version.**
