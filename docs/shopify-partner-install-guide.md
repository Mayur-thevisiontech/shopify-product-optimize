# Shopify Partner Store Installation Guide

This guide walks you step-by-step through connecting and running the **Shopify Product SEO Compatibility App** against a **Shopify Partner Development Store**.

> **Read-Only Safety Guarantee:** This app only requests the **`read_products`** Admin API scope. It **never** creates, updates, or deletes products, descriptions, images, or store settings.

---

## Before You Start (Prerequisites)

- **Node.js `>= 20`** (this machine has `v24.21.0` and npm `11.19.0`)
- A **Shopify Partner account** (`https://partners.shopify.com`)
- A **Development Store** inside your Partner account with at least a few products (including sample descriptions and images so the SEO checks have real data to inspect)
- **Shopify CLI** (optional — `v5.2.10` is already installed on this machine if you later convert this into a full embedded OAuth app)
- **Project folder:** `E:\All Antigravity practice\Shopify app development`

> **Why isn't your Shopify Partner account connected automatically yet?**  
> Connecting a Partner account requires your interactive login and explicit secret approval. Right now, no Shopify integration or saved key exists in Munder Difflin, and `backend/.env` has not been created. Follow the steps below to connect safely without pasting secrets into chat.

---

## Step 1 — Create or Open Your Development Store

1. Sign in to [Shopify Partners](https://partners.shopify.com).
2. Go to **Stores** in the left sidebar.
3. Either select an existing **Development store** or click **Add store → Create development store**:
   - Choose **Create a store to test and build**.
   - Enter a store name (your store domain will look like `your-store-name.myshopify.com`).
   - Optionally check **Start with test data** so Shopify adds sample products immediately.
4. Open your development store's **Admin** and confirm you have products under **Products**.
5. Copy your exact `.myshopify.com` domain (for example: `my-seo-dev-store.myshopify.com`). Do **not** use a custom domain or include `https://` in `.env` (though the backend strips `https://` automatically if included).

---

## Step 2 — Create the App and Grant `read_products` Scope

Shopify supports two ways to obtain an Admin API access token for a development store. Use **Path A** (Shopify's current Dev Dashboard workflow). Use **Path B** only if your dev store still shows legacy custom apps in Admin settings.

### Path A — Shopify Dev Dashboard (Recommended / Current Workflow)

1. Open your development store Admin or Partner Dashboard and launch the **Dev Dashboard** (via **Settings → Apps and sales channels → Develop apps**, or the Dev Dashboard `</>` icon).
2. Click **Create app → Start from Dev Dashboard**.
3. Name it `Catalog SEO Check (Local Dev)` and click **Create**.
4. Open **Versions** and click **Create version**.
5. Under **Access – Scopes**, add **`read_products`** (do **not** add write scopes).
6. If asked for app URLs during testing, use placeholder local URLs (e.g., `http://localhost:5173`).
7. Click **Release** to publish the version.
8. Return to the app overview, click **Install App**, select your development store, verify only **`read_products`** is requested, and click **Install**.
9. Open **Credentials** and copy your **Client ID** and **Client Secret** (keep the Client Secret private like a password).
10. Exchange your Client ID and Client Secret for an Admin API access token using PowerShell (replace placeholders locally — do **not** save real secrets in git):

```powershell
$shop = "your-store-name.myshopify.com"
$body = @{
    client_id     = "YOUR_CLIENT_ID"
    client_secret = "YOUR_CLIENT_SECRET"
    grant_type    = "client_credentials"
} | ConvertTo-Json

$resp = Invoke-RestMethod `
    -Uri "https://$shop/admin/oauth/access_token" `
    -Method Post `
    -ContentType "application/json" `
    -Body $body

# Copy the returned access_token value into backend/.env (avoid printing in shared logs)
$resp.access_token | Set-Clipboard
Write-Output "Access token copied to clipboard. Scope: $($resp.scope)"
```

> **Note:** If your app is configured strictly for browser Authorization Code OAuth rather than Client Credentials, run the standard OAuth install redirect to obtain the token, or use Path B if available on your store.

### Path B — Store Admin Custom App (Legacy, If Available)

1. In your **Development Store Admin**, go to **Settings → Apps and sales channels → Develop apps**.
2. Click **Create an app**, name it `Catalog SEO Check (Local Dev)`, and click **Create app**.
3. Click **Configure Admin API scopes**.
4. Enable **`read_products`** only, then click **Save**.
5. Click **Install app** and confirm.
6. Under **API credentials**, click **Reveal token once** and copy the **Admin API access token** (`shpat_...`). Save it immediately — Shopify only shows it once.

---

## Step 3 — Configure the Backend (`backend/.env`)

1. Copy the example file (never commit `.env`):

```powershell
Copy-Item `
  "E:\All Antigravity practice\Shopify app development\backend\.env.example" `
  "E:\All Antigravity practice\Shopify app development\backend\.env"
```

2. Open `backend/.env` in your editor and fill in your two Shopify values:

```env
# Server configuration
PORT=4000
CORS_ORIGIN=http://localhost:5173
CACHE_TTL_MS=60000

# Shopify Admin GraphQL API (read-only)
SHOPIFY_STORE_DOMAIN=your-store-name.myshopify.com
SHOPIFY_ADMIN_ACCESS_TOKEN=YOUR_ADMIN_API_ACCESS_TOKEN
SHOPIFY_API_VERSION=2025-01
SHOPIFY_MAX_PRODUCTS=250
```

| Variable | Required | Description |
| --- | --- | --- |
| `SHOPIFY_STORE_DOMAIN` | Yes (live mode) | Store `.myshopify.com` domain (no protocol/path). |
| `SHOPIFY_ADMIN_ACCESS_TOKEN` | Yes (live mode) | Read-only Admin API token (`read_products` scope). |
| `SHOPIFY_API_VERSION` | No | Admin GraphQL API version (default: `2025-01`). |
| `SHOPIFY_MAX_PRODUCTS` | No | Maximum products fetched per sync (default: `250`). |
| `CACHE_TTL_MS` | No | In-memory cache TTL in ms (default: `60000`). Pass `?refresh=true` to bypass. |
| `PORT` | No | Backend HTTP port (default: `4000`). |
| `CORS_ORIGIN` | No | Allowed frontend origin(s), comma-separated (default: `*` in dev). |

> **Automatic fallback:** If either `SHOPIFY_STORE_DOMAIN` or `SHOPIFY_ADMIN_ACCESS_TOKEN` is left blank, the backend prints a warning (if partial) and safely starts in **`mock` mode** with 12 demo products.

> **Alternative (Munder Difflin Secrets Store):** Instead of storing the token in a `.env` file, you can save `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_ADMIN_ACCESS_TOKEN` inside Munder Difflin under **Integrations → Keys and secrets** so agents can invoke commands via `md-secret run` without reading your secret values.

---

## Step 4 — Optional Frontend Environment (`frontend/.env.local`)

By default, the frontend proxies `/api` requests straight to `http://localhost:4000`, so **no frontend env file is required** for local development.

If you run the backend on a different host/port, copy `frontend/.env.example` to `frontend/.env.local`:

```env
VITE_API_BASE_URL=
VITE_DEV_PROXY_TARGET=http://localhost:4000
VITE_USE_MOCK_DATA=false
```

---

## Step 5 — Start Backend & Frontend Together

Open **two PowerShell terminals**:

### Terminal 1 — Start the Backend API
```powershell
cd "E:\All Antigravity practice\Shopify app development\backend"
npm install
npm start
```

Expected output:
```text
[shopify-seo-compatibility-backend] listening on http://localhost:4000 (mode=shopify)
```

*(If it prints `mode=mock`, double-check Step 3 and make sure both Shopify variables are saved in `backend/.env`.)*

### Terminal 2 — Start the Frontend UI
```powershell
cd "E:\All Antigravity practice\Shopify app development\frontend"
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## Step 6 — Verify Live Store Connection

Run these quick checks in a third PowerShell terminal:

```powershell
# 1. Confirm live Shopify mode (never reveals tokens)
Invoke-RestMethod "http://localhost:4000/api/health"

# 2. Confirm catalog KPI summary loads from your dev store
Invoke-RestMethod "http://localhost:4000/api/seo/summary"

# 3. Force a fresh fetch (bypass 60s cache) after editing products in Shopify
Invoke-RestMethod "http://localhost:4000/api/products/seo?refresh=true&limit=5"
```

Verify that:
- `GET /api/health` returns `"status": "ok"`, `"mode": "shopify"`, and `"shopifyConfigured": true`.
- `GET /api/seo/summary` returns `"source": "shopify"` and matches your dev store's product count.
- The frontend at `http://localhost:5173` loads your real dev store products (no `Demo mode` badge).

---

## Optional — Connect Shopify CLI on This Machine

`shopify` CLI `v5.2.10` is already installed on this computer. You do **not** need Shopify CLI to run this standalone dashboard, **but** if you want to link your Partner account for future embedded Shopify Admin apps or CLI theme/app commands, run this yourself in an interactive terminal:

```powershell
shopify version
shopify auth logout   # optional, clears any stale session
shopify app info      # triggers browser login if prompted
```

Complete the browser sign-in prompt using your Shopify Partner account. Never share session tokens or API secrets in chat.

---

## Security Checklist

- [ ] Only the **`read_products`** scope is enabled.
- [ ] `backend/.env` and `frontend/.env.local` are **not** committed to git.
- [ ] No tokens are pasted into chat, screenshots, or documentation.
- [ ] `CORS_ORIGIN` is restricted to your actual frontend origin before any staging/production hosting.
- [ ] When you finish testing, uninstall the test app or rotate/revoke the token in Shopify Partners if you no longer need it.

---

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Backend logs `mode=mock` | Missing `SHOPIFY_STORE_DOMAIN` or `SHOPIFY_ADMIN_ACCESS_TOKEN` in `backend/.env` | Fill in both variables, save `.env`, and restart `npm start`. |
| `502 SHOPIFY_API_ERROR` (`HTTP 401`) | Invalid, revoked, or expired access token | Regenerate the token in Step 2 and update `backend/.env`. |
| `502 SHOPIFY_API_ERROR` (`Access denied`) | Missing `read_products` scope on the app version or store install | Add `read_products`, release a new version (Path A), reinstall on the dev store, and reissue token. |
| `totalProducts: 0` in summary | Development store has no products yet | Add test products (or use **Start with test data**) in your dev store Admin, then request `?refresh=true`. |
| Frontend shows `Demo mode` badge | Backend isn't running on `:4000`, or `VITE_USE_MOCK_DATA=true` | Start backend on `:4000`, check `frontend/.env.local`, and refresh the browser. |
| Port `4000` already in use | Another local process is bound to `4000` | Change `PORT=4001` in `backend/.env` and `VITE_DEV_PROXY_TARGET=http://localhost:4001` in `frontend/.env.local`. |
| Changes in Shopify don't show immediately | 60-second in-memory cache (`CACHE_TTL_MS=60000`) | Wait 60 seconds or hit `?refresh=true`. |
