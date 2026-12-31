# OptiProduct — Render Deployment & Shopify Dev Dashboard Setup Guide

This guide walks you through hosting **OptiProduct** permanently on **Render** (free Node web service) and connecting it to **`testing-medlab.myshopify.com`** in the **Shopify Dev Dashboard**.

> **Security rule:** Never commit `.env` files, Client Secrets, or Admin API tokens to GitHub, and never paste secrets into chat.

---

## Step 1: Safe GitHub Push (Verify `.env` is Ignored)

The root `.gitignore` is configured to ignore `.env`, `.env.*` (except `!.env.example`), `.env.local`, `node_modules/`, `frontend/dist/`, `.shopify/`, and `.impeccable/`.

Before pushing to GitHub, run these checks from the project root (`E:\All Antigravity practice\Shopify app development`):

```powershell
# 1. Confirm secret files are ignored by Git
git check-ignore -v backend/.env frontend/.env.local

# 2. Check what will be staged (ensure NO .env or token files appear)
git status
```

If `backend/.env` or `frontend/.env.local` exists, `git check-ignore` must show `.gitignore` matching them, and neither file may appear in `git status`.

Once verified, commit and push your repository to GitHub:

```powershell
git add .
git commit -m "Add OptiProduct app with Render blueprint and .gitignore"
git push -u origin main
```

*(If your default branch is named `master`, replace `main` with `master`.)*

---

## Step 2: Deploy on Render

You can deploy either with **Render Blueprint** (recommended, uses `render.yaml`) or **Manual Web Service** settings.

### Option A: Blueprint Deploy (`render.yaml` — Recommended)

1. Sign in to [Render](https://dashboard.render.com/).
2. Click **New +** -> **Blueprint**.
3. Connect your GitHub account and select your **OptiProduct** repository.
4. Render automatically detects `render.yaml` and creates the `optiproduct` web service.
5. When prompted for the unsynced environment variables (`sync: false`), enter:
   - **`SHOPIFY_STORE_DOMAIN`**: `testing-medlab.myshopify.com`
   - **`SHOPIFY_ADMIN_ACCESS_TOKEN`**: *(leave blank for a moment if you have not generated it yet; you will set it in Step 4)*
   - **`CORS_ORIGIN`**: `https://<your-service>.onrender.com` *(you can update this right after Render assigns your URL)*
6. Click **Apply** to start the first build.

### Option B: Manual Web Service Fallback

If you prefer creating the service manually:

1. In Render, click **New +** -> **Web Service** and connect your GitHub repository.
2. Fill in these exact settings:
   - **Name:** `optiproduct` (or your preferred name)
   - **Runtime:** `Node`
   - **Plan:** `Free`
   - **Build Command:**
     ```bash
     npm install --prefix backend && npm install --prefix frontend && npm run build --prefix frontend
     ```
   - **Start Command:**
     ```bash
     npm start --prefix backend
     ```
   - **Health Check Path:** `/api/health`
3. Under **Environment Variables**, add:

| Key | Value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Runs Express in production mode |
| `PORT` | `4000` | Backend listen port |
| `SHOPIFY_API_VERSION` | `2025-01` | Shopify Admin GraphQL API version |
| `SHOPIFY_MAX_PRODUCTS` | `250` | Max products synced per fetch |
| `CACHE_TTL_MS` | `60000` | 60-second in-memory catalog cache |
| `VITE_SHOPIFY_API_KEY` | `08edd74c3cf3daf5600000850f24eadc` | Public Client ID (compiles App Bridge v4 meta tag into `frontend/dist`) |
| `SHOPIFY_STORE_DOMAIN` | `testing-medlab.myshopify.com` | Target store domain |
| `SHOPIFY_ADMIN_ACCESS_TOKEN` | *(set in Step 4)* | Admin API token (secret) |
| `CORS_ORIGIN` | `https://<your-service>.onrender.com` | Your live Render URL |

4. Click **Create Web Service**.
5. Once the service is created, copy your live URL at the top of the Render dashboard (for example, `https://optiproduct.onrender.com`).
6. If you left `CORS_ORIGIN` as a placeholder, go to **Environment**, set `CORS_ORIGIN` to your exact `https://<your-service>.onrender.com` URL (no trailing slash), and save.

---

## Step 3: Configure Shopify Dev Dashboard (`OptiProduct`)

Open the [Shopify Dev Dashboard](https://dev.shopify.com/) -> **Apps** -> **OptiProduct** (Client ID: `08edd74c3cf3daf5600000850f24eadc`), and configure these exact settings:

1. **App URL:**
   ```text
   https://<your-service>.onrender.com
   ```
2. **Allowed redirection URL(s):**
   ```text
   https://<your-service>.onrender.com/auth/callback
   ```
3. **Embed app in Shopify admin:** **ON** (enabled)
4. **Access scopes:**
   ```text
   read_products,write_products,write_files
   ```
5. **API version:** `2025-01`
6. Click **Release** (create/release the new app version).
7. Set **Distribution** to **Custom** and select **`testing-medlab.myshopify.com`**.
8. Open the install link for `testing-medlab.myshopify.com` and click **Install** / **Accept permissions** so the store grants `read_products`, `write_products`, and `write_files`.

---

## Step 4: Generate the `testing-medlab.myshopify.com` Admin API Token Locally

Run this **locally on your computer** (do not paste your Client Secret or returned token into chat) to exchange your OptiProduct Client ID and Client Secret for an Admin API access token:

```powershell
$store = "testing-medlab.myshopify.com"
$clientId = "08edd74c3cf3daf5600000850f24eadc"
$clientSecret = Read-Host "Paste your OptiProduct Client Secret" -AsSecureString
$plainSecret = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
  [Runtime.InteropServices.Marshal]::SecureStringToBSTR($clientSecret)
)

$resp = Invoke-RestMethod -Method Post `
  -Uri "https://$store/admin/oauth/access_token" `
  -ContentType "application/x-www-form-urlencoded" `
  -Body @{
    grant_type    = "client_credentials"
    client_id     = $clientId
    client_secret = $plainSecret
  }

# Copy the printed access_token to your clipboard or terminal
$resp.access_token
```

1. Copy the `access_token` output.
2. In **Render** -> your **optiproduct** service -> **Environment**, add or edit:
   - Key: `SHOPIFY_ADMIN_ACCESS_TOKEN`
   - Value: *(paste the `access_token`)*
3. Click **Save Changes** -> Render automatically redeploys with live Shopify mode enabled.

> **Important — 24-Hour Token TTL:** Tokens issued via `client_credentials` expire after **24 hours** (`expires_in: 86399` seconds). When the token expires, re-run the local command above and update `SHOPIFY_ADMIN_ACCESS_TOKEN` in Render -> Environment.

---

## Step 5: Verification

### 1. Check `/api/health`

Open in your browser (or via `Invoke-RestMethod`):

```text
https://<your-service>.onrender.com/api/health
```

Confirm the JSON response includes:
- `"status": "ok"`
- `"mode": "shopify"`
- `"shopifyConfigured": true`
- `"storeDomain": "testing-medlab.myshopify.com"`
- `"canWriteProducts": true`
- `"canWriteFiles": true`

### 2. Open OptiProduct inside Shopify Admin

1. Log in to `https://admin.shopify.com/store/testing-medlab` (your `testing-medlab.myshopify.com` admin).
2. Go to **Apps** -> **OptiProduct**.
3. Verify the Polaris SEO dashboard loads inside the Shopify Admin iframe, displays your real products, and allows title/description/alt-tag fixes.

> **Render Free-Tier Cold Start Note:** On Render's free plan, services spin down after ~15 minutes of inactivity. The first request after sleeping takes roughly **30–50 seconds** to wake up; subsequent requests are fast.
