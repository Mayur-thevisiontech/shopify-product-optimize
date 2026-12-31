# Shopify Product SEO Compatibility App — API Contract

**Version:** `1.3.0`  
**Owner:** Backend (`backend-and-full-stack-engineer-myb68me5`)  
**Consumer:** Frontend (`mayur-myb4z1l8`)  
**Base URL (local dev):** `http://localhost:4000` (configurable via `PORT`)

### Changelog
- **v1.3.0 (`MSP-14`):** Added `POST /api/products/seo/bulk-update` (`1..250` products per request, `2mb` JSON limit, `POST` enabled in CORS) with upfront scope checking, sequential throttle-safe execution with backoff, per-item error isolation, and fresh re-scoring for the universal **Fix all** action.
- **v1.2.0 (`MSP-12`):** Extended `PATCH /api/products/:id/seo` to accept `images?: Array<{ id: string, altText: string }>` (verified `2025-01` mutation: `fileUpdate(files: [FileUpdateInput!]!)` using `MediaImage` GIDs — `productUpdateMedia` was removed in `2025-01`). Added `mediaId` on each image item (optional full `gid://shopify/MediaImage/...` GID) and `canWriteFiles: boolean` on `GET /api/health` (`fileUpdate` requires `write_files` scope).
- **v1.1.0 (`MSP-9`):** Added `canWriteProducts` and `grantedScopes` to `GET /api/health` (plus `storeDomain` from `MSP-8`), and added `PATCH /api/products/:id/seo` to update product `title` and/or `descriptionHtml` (read-only audit stays default until `write_products` scope is granted).
- **v1.0.0 (`MSP-4`):** Initial read-only SEO compatibility endpoints.

---

## 1. Conventions

- **Format:** All request and response bodies are UTF-8 JSON (`Content-Type: application/json; charset=utf-8`).
- **Timestamps:** ISO-8601 UTC strings (e.g. `2026-12-31T06:20:00.000Z`).
- **CORS:** Enabled via `CORS_ORIGIN` (defaults to `*` in local/mock dev mode).
- **Read/Write safety:** All `GET` endpoints are strictly read-only. Only `PATCH /api/products/:id/seo` can modify a product (`title`, `descriptionHtml`, and/or `images[].altText`), and in `"shopify"` mode it checks live scopes first (`write_products` for title/description, `write_files` for image alt text via `fileUpdate` — returning `403 MISSING_WRITE_SCOPE` when absent).
- **Data source mode:** Every data endpoint returns `source: "mock" | "shopify"`.
  - When Shopify credentials (`SHOPIFY_STORE_DOMAIN`, `SHOPIFY_ADMIN_ACCESS_TOKEN`) are absent, the backend runs automatically in `"mock"` mode with a realistic demo catalog.
  - When configured, the backend queries the Shopify Admin GraphQL API (`POST /admin/api/<SHOPIFY_API_VERSION>/graphql.json`).
- **Product IDs:**
  - `id`: URL-safe identifier used in REST paths (e.g. `"prod_1001"` in mock mode, or the numeric tail of the Shopify GID such as `"8429103847123"` in live mode).
  - `shopifyId`: Full Shopify GraphQL GID (e.g. `"gid://shopify/Product/8429103847123"`).
  - `GET /api/products/:id/seo` accepts either `id` or a URL-encoded `shopifyId`.

### Standard Error Envelope

All `4xx` / `5xx` responses use:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Product with id 'prod_9999' was not found.",
    "details": null
  }
}
```

| HTTP Status | `error.code` | Meaning |
| --- | --- | --- |
| `400` | `BAD_REQUEST` | Invalid query parameter, malformed JSON body, or invalid `PATCH` payload. |
| `403` | `MISSING_WRITE_SCOPE` | Live Shopify token does not include the `write_products` scope required for `PATCH /api/products/:id/seo`. |
| `404` | `NOT_FOUND` | Unknown route or product ID not found. |
| `422` | `SHOPIFY_USER_ERROR` | Shopify Admin GraphQL `productUpdate` returned validation `userErrors`. |
| `500` | `SHOPIFY_CONFIG_ERROR` | Incomplete or invalid Shopify environment configuration. |
| `502` | `SHOPIFY_API_ERROR` | Shopify Admin GraphQL request failed or returned GraphQL errors. |
| `500` | `INTERNAL_ERROR` | Unexpected server error. |

---

## 2. Scoring Model & Enums

### Status Enum
```ts
type SeoStatus = "pass" | "warning" | "fail";
```

### Weights (Total: `0–100`, integer)
| Check | Max Score | Key Signals |
| --- | --- | --- |
| `checks.title` | `35` | Non-empty, optimal length `30–60` chars, no excessive capitalization, no spam punctuation/keywords/repetition. |
| `checks.description` | `35` | Non-empty plain text, length `>= 150` chars, clean HTML/text structure (paragraphs/lists/headings, no placeholder text, no `<script>`/`<style>` or broken markup). |
| `checks.images` | `30` | Per-image alt-tag presence, coverage ratio (`presentCount / totalCount`), low-quality filename/placeholder alt detection. |

### Overall Product Status Derivation
- `fail` — overall `score < 50`, **or** any check has `status === "fail"` (`title_missing`, `description_missing`, or `alt_missing_all`).
- `pass` — overall `score >= 80` **and** all three checks have `status === "pass"`.
- `warning` — all other cases (e.g. `50 <= score < 80`, or `score >= 80` with at least one check in `warning`).

### Issue Codes (`issues[].code`)

| Code | Check | Severity | Trigger |
| --- | --- | --- | --- |
| `title_missing` | `title` | `fail` | Title is empty or whitespace only. |
| `title_too_short` | `title` | `warning` | Trimmed title length `< 30` chars. |
| `title_too_long` | `title` | `warning` | Trimmed title length `> 60` chars. |
| `title_excessive_caps` | `title` | `warning` | Excessive uppercase letters (`>= 8` alphabetic chars and `> 50%` uppercase, or `>= 2` ALL-CAPS words of 4+ chars excluding standard acronyms). |
| `title_spam` | `title` | `warning` | Excessive punctuation (`!!!`, `???`, `$$$`), promotional spam phrases (`BUY NOW`, `FREE SHIPPING`, `100% GUARANTEED`, etc.), or heavy word repetition. |
| `description_missing` | `description` | `fail` | Description is empty or empty after stripping HTML tags. |
| `description_too_short` | `description` | `warning` | Plain-text description length `< 150` chars. |
| `description_poor_structure` | `description` | `warning` | Long unformatted wall of text (`>= 400` chars with no block/list/heading HTML tags or paragraph breaks), `<script>`/`<style>` tags, inline `style=` overuse, unbalanced/broken tags, or placeholder copy (`lorem ipsum`, `TBD`). |
| `images_missing` | `images` | `warning` | Product has `0` images (alt-tag coverage cannot be verified). |
| `alt_missing_all` | `images` | `fail` | Product has `>= 1` image and `0` have non-empty alt text. |
| `alt_missing_some` | `images` | `warning` | Product has `>= 1` image and some (but not all) are missing alt text. |
| `alt_low_quality` | `images` | `warning` | One or more non-empty alt texts look like filenames (`IMG_1234.jpg`) or generic placeholders (`image`, `photo`, `product`). |

**Category shorthand aliases** accepted by `?issue=`:
- `title` — matches any `title_*` issue
- `description` — matches any `description_*` issue
- `alt` or `images` — matches any `images_*` or `alt_*` issue

---

## 3. TypeScript Schemas

```ts
export interface ApiErrorResponse {
  error: {
    code:
      | "BAD_REQUEST"
      | "MISSING_WRITE_SCOPE"
      | "NOT_FOUND"
      | "SHOPIFY_USER_ERROR"
      | "SHOPIFY_CONFIG_ERROR"
      | "SHOPIFY_API_ERROR"
      | "INTERNAL_ERROR";
    message: string;
    details: unknown | null;
  };
}

export interface HealthResponse {
  status: "ok";
  service: "shopify-seo-compatibility-backend";
  version: string;
  mode: "mock" | "shopify";
  shopifyConfigured: boolean;
  storeDomain: string | null;
  canWriteProducts: boolean;
  canWriteFiles: boolean;
  grantedScopes: string[];
  timestamp: string;
}

export interface ProductImageAltUpdate {
  id: string;      // matches checks.images.items[].id OR full mediaId GID
  altText: string; // trimmed string, <= 512 chars
}

export interface ProductSeoUpdateRequest {
  title?: string;
  descriptionHtml?: string;
  images?: ProductImageAltUpdate[];
}

export interface ProductSeoBulkUpdateItem extends ProductSeoUpdateRequest {
  id: string;
}

export interface ProductSeoBulkUpdateRequest {
  updates: ProductSeoBulkUpdateItem[]; // 1..250 items
}

export interface ProductSeoBulkUpdateResult {
  id: string;
  ok: boolean;
  product?: ProductSeoReport & {
    descriptionHtml: string;
    descriptionText: string;
  };
  error?: {
    code: string;
    message: string;
    details: unknown | null;
  };
}

export interface ProductSeoBulkUpdateResponse {
  source: "mock" | "shopify";
  appliedTo: "mock" | "shopify";
  total: number;
  succeeded: number;
  failed: number;
  results: ProductSeoBulkUpdateResult[];
}

export interface ProductSeoUpdateResponse {
  source: "mock" | "shopify";
  appliedTo: "mock" | "shopify";
  updatedAt: string;
  product: ProductSeoReport & {
    descriptionHtml: string;
    descriptionText: string;
  };
}

export interface SeoIssue {
  code: string;
  category: "title" | "description" | "images";
  severity: SeoStatus;
  label: string;
  message: string;
  fixHint: string;
}

export interface TitleCheck {
  status: SeoStatus;
  score: number;      // 0..35
  maxScore: 35;
  value: string;
  length: number;
  optimalMin: 30;
  optimalMax: 60;
  hasExcessiveCaps: boolean;
  hasSpamSignals: boolean;
  reason: string;
  fixHint: string | null;
  issues: SeoIssue[];
}

export interface DescriptionCheck {
  status: SeoStatus;
  score: number;      // 0..35
  maxScore: 35;
  length: number;     // plain-text char count after stripping HTML
  wordCount: number;
  minLength: 150;
  hasHtmlStructure: boolean;
  hasCleanMarkup: boolean;
  hasPlaceholderText: boolean;
  structureNotes: string[];
  reason: string;
  fixHint: string | null;
  issues: SeoIssue[];
}

export interface ImageAltEntry {
  id: string;       // short numeric MediaImage ID (e.g. "24034948153531") or mock id ("img_1005_3")
  mediaId?: string; // full Shopify MediaImage GID when in shopify mode ("gid://shopify/MediaImage/...")
  url: string;
  filename: string;
  position: number;
  altText: string;
  hasAlt: boolean;
  status: SeoStatus;  // "pass" | "warning" | "fail"
  reason: string;
  fixHint: string | null;
}

export interface ImagesCheck {
  status: SeoStatus;
  score: number;           // 0..30
  maxScore: 30;
  totalCount: number;
  presentCount: number;
  missingCount: number;
  lowQualityCount: number;
  coveragePercent: number; // 0..100 integer (0 when totalCount === 0)
  reason: string;
  fixHint: string | null;
  items: ImageAltEntry[];
  missingAltImages: ImageAltEntry[];
  issues: SeoIssue[];
}

export interface ProductSeoReport {
  id: string;
  shopifyId: string;
  title: string;
  handle: string;
  vendor: string;
  productType: string;
  productStatus: "ACTIVE" | "DRAFT" | "ARCHIVED";
  featuredImageUrl: string | null;
  score: number;           // 0..100 integer
  status: SeoStatus;
  issueCount: number;
  issues: SeoIssue[];
  checks: {
    title: TitleCheck;
    description: DescriptionCheck;
    images: ImagesCheck;
  };
  recommendations: string[];
  updatedAt: string;
}

export interface ProductSeoDetailResponse {
  source: "mock" | "shopify";
  generatedAt: string;
  product: ProductSeoReport & {
    descriptionHtml: string;
    descriptionText: string;
  };
}

export interface ProductsSeoListResponse {
  source: "mock" | "shopify";
  generatedAt: string;
  filters: {
    search: string;
    status: SeoStatus[];
    issue: string | null;
    sort: "score_asc" | "score_desc" | "title_asc" | "title_desc" | "updated_desc";
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  items: ProductSeoReport[];
}

export interface SeoSummaryResponse {
  source: "mock" | "shopify";
  generatedAt: string;
  totalProducts: number;
  averageScore: number; // 0..100 integer
  statusCounts: {
    pass: number;
    warning: number;
    fail: number;
  };
  checkStatusCounts: {
    title: { pass: number; warning: number; fail: number };
    description: { pass: number; warning: number; fail: number };
    images: { pass: number; warning: number; fail: number };
  };
  imageStats: {
    totalImages: number;
    withAlt: number;
    missingAlt: number;
    coveragePercent: number;
  };
  issueCounts: Record<string, number>;
  topIssues: Array<{
    code: string;
    category: "title" | "description" | "images";
    label: string;
    severity: SeoStatus;
    count: number;
  }>;
}
```

---

## 4. Endpoints

### `GET /api/health`

Health check, active mode, store domain, and live `write_products` scope detection (never exposes secrets or tokens).

In `"shopify"` mode, scopes are detected via cached read-only GraphQL `currentAppInstallation { accessScopes { handle } }`. In `"mock"` mode, `canWriteProducts` and `canWriteFiles` are `true` and `grantedScopes` is `["read_products", "write_products", "write_files"]`.

**Sample Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "shopify-seo-compatibility-backend",
  "version": "1.0.0",
  "mode": "mock",
  "shopifyConfigured": false,
  "storeDomain": null,
  "canWriteProducts": true,
  "canWriteFiles": true,
  "grantedScopes": ["read_products", "write_products", "write_files"],
  "timestamp": "2026-12-31T08:50:00.000Z"
}
```

---

### `GET /api/seo/summary`

Aggregate KPI metrics across the entire product catalog.

**Optional Query Params:**
- `refresh`: `"true"` (in `shopify` mode, bypasses the short in-memory cache and re-fetches from Shopify).

**Sample Response (`200 OK`):**
```json
{
  "source": "mock",
  "generatedAt": "2026-12-31T06:20:00.000Z",
  "totalProducts": 12,
  "averageScore": 68,
  "statusCounts": {
    "pass": 4,
    "warning": 4,
    "fail": 4
  },
  "checkStatusCounts": {
    "title": { "pass": 5, "warning": 6, "fail": 1 },
    "description": { "pass": 6, "warning": 5, "fail": 1 },
    "images": { "pass": 5, "warning": 5, "fail": 2 }
  },
  "imageStats": {
    "totalImages": 31,
    "withAlt": 20,
    "missingAlt": 11,
    "coveragePercent": 65
  },
  "issueCounts": {
    "alt_missing_some": 4,
    "title_too_short": 2,
    "description_too_short": 3
  },
  "topIssues": [
    {
      "code": "alt_missing_some",
      "category": "images",
      "label": "Some images missing alt text",
      "severity": "warning",
      "count": 4
    }
  ]
}
```

---

### `GET /api/products/seo`

Paginated, filterable list of product SEO compatibility reports.

**Query Parameters (all optional):**

| Param | Type | Default | Description |
| --- | --- | --- | --- |
| `search` | `string` | `""` | Case-insensitive match on `title`, `handle`, `vendor`, `productType`, or `id`. |
| `status` | `string` | all | Single or comma-separated: `pass`, `warning`, `fail` (e.g. `status=warning,fail`). |
| `issue` | `string` | `null` | Exact issue code (e.g. `alt_missing_all`, `title_too_short`) or category alias (`title`, `description`, `alt`, `images`). |
| `sort` | `string` | `score_asc` | One of: `score_asc`, `score_desc`, `title_asc`, `title_desc`, `updated_desc`. |
| `page` | `integer` | `1` | 1-based page number (`>= 1`). |
| `limit` | `integer` | `25` | Items per page (`1..100`). |
| `refresh` | `"true"` | — | In `shopify` mode, refreshes the product cache. |

**Sample Request:**
`GET /api/products/seo?status=warning,fail&issue=alt&sort=score_asc&page=1&limit=10`

**Sample Response (`200 OK`):**
```json
{
  "source": "mock",
  "generatedAt": "2026-12-31T06:20:00.000Z",
  "filters": {
    "search": "",
    "status": ["warning", "fail"],
    "issue": "alt",
    "sort": "score_asc"
  },
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPrevPage": false
  },
  "items": [
    {
      "id": "prod_1005",
      "shopifyId": "gid://shopify/Product/8429103847105",
      "title": "Handcrafted Walnut Desk Organizer with Brass Tray",
      "handle": "handcrafted-walnut-desk-organizer-brass-tray",
      "vendor": "Northwood Goods",
      "productType": "Office Accessories",
      "productStatus": "ACTIVE",
      "featuredImageUrl": "https://cdn.shopify.com/demo/walnut-organizer-front.jpg",
      "score": 90,
      "status": "warning",
      "issueCount": 1,
      "issues": [
        {
          "code": "alt_missing_some",
          "category": "images",
          "severity": "warning",
          "label": "Some images missing alt text",
          "message": "1 of 3 product images is missing alt text.",
          "fixHint": "Add descriptive alt text including the product name and visible angle or detail to each missing image."
        }
      ],
      "checks": {
        "title": {
          "status": "pass",
          "score": 35,
          "maxScore": 35,
          "value": "Handcrafted Walnut Desk Organizer with Brass Tray",
          "length": 49,
          "optimalMin": 30,
          "optimalMax": 60,
          "hasExcessiveCaps": false,
          "hasSpamSignals": false,
          "reason": "Title length (49 chars) is within the optimal 30–60 character range with clean casing and no spam signals.",
          "fixHint": null,
          "issues": []
        },
        "description": {
          "status": "pass",
          "score": 35,
          "maxScore": 35,
          "length": 312,
          "wordCount": 49,
          "minLength": 150,
          "hasHtmlStructure": true,
          "hasCleanMarkup": true,
          "hasPlaceholderText": false,
          "structureNotes": ["Structured with semantic HTML paragraphs and bullet list."],
          "reason": "Description has 312 characters of clean, well-structured content (minimum 150).",
          "fixHint": null,
          "issues": []
        },
        "images": {
          "status": "warning",
          "score": 20,
          "maxScore": 30,
          "totalCount": 3,
          "presentCount": 2,
          "missingCount": 1,
          "lowQualityCount": 0,
          "coveragePercent": 67,
          "reason": "2 of 3 images have alt text (67% coverage); 1 image is missing alt text.",
          "fixHint": "Write concise, descriptive alt text for the 1 missing image.",
          "items": [
            {
              "id": "img_1005_1",
              "url": "https://cdn.shopify.com/demo/walnut-organizer-front.jpg",
              "filename": "walnut-organizer-front.jpg",
              "position": 1,
              "altText": "Handcrafted walnut desk organizer with removable brass tray on oak desk",
              "hasAlt": true,
              "status": "pass",
              "reason": "Descriptive alt text present.",
              "fixHint": null
            },
            {
              "id": "img_1005_2",
              "url": "https://cdn.shopify.com/demo/walnut-organizer-detail.jpg",
              "filename": "walnut-organizer-detail.jpg",
              "position": 2,
              "altText": "Close-up of dovetail walnut wood joinery and brushed brass pen tray",
              "hasAlt": true,
              "status": "pass",
              "reason": "Descriptive alt text present.",
              "fixHint": null
            },
            {
              "id": "img_1005_3",
              "url": "https://cdn.shopify.com/demo/walnut-organizer-side.jpg",
              "filename": "walnut-organizer-side.jpg",
              "position": 3,
              "altText": "",
              "hasAlt": false,
              "status": "fail",
              "reason": "Alt text is missing.",
              "fixHint": "Describe what 'walnut-organizer-side.jpg' shows, e.g. product name, color, and angle."
            }
          ],
          "missingAltImages": [
            {
              "id": "img_1005_3",
              "url": "https://cdn.shopify.com/demo/walnut-organizer-side.jpg",
              "filename": "walnut-organizer-side.jpg",
              "position": 3,
              "altText": "",
              "hasAlt": false,
              "status": "fail",
              "reason": "Alt text is missing.",
              "fixHint": "Describe what 'walnut-organizer-side.jpg' shows, e.g. product name, color, and angle."
            }
          ],
          "issues": [
            {
              "code": "alt_missing_some",
              "category": "images",
              "severity": "warning",
              "label": "Some images missing alt text",
              "message": "1 of 3 product images is missing alt text.",
              "fixHint": "Add descriptive alt text including the product name and visible angle or detail to each missing image."
            }
          ]
        }
      },
      "recommendations": [
        "Add descriptive alt text to 1 remaining product image (walnut-organizer-side.jpg)."
      ],
      "updatedAt": "2026-12-28T10:15:00.000Z"
    }
  ]
}
```

**Formula:** `score = title.score (0–35) + description.score (0–35) + images.score (0–30)`. For example, 2 of 3 images with valid alt text yields `Math.round((2 / 3) * 30) = 20`, giving `35 + 35 + 20 = 90` with overall `status: "warning"` because `alt_missing_some` is active.

---

### `GET /api/products/:id/seo`

Returns full SEO audit detail for a single product, including raw `descriptionHtml` and extracted plain-text `descriptionText` for the detail drawer.

**Path Parameters:**
- `id`: Product short `id` (e.g. `prod_1005`) or URL-encoded `shopifyId` (`gid%3A%2F%2Fshopify%2FProduct%2F8429103847105`).

**Sample Response (`200 OK`):**
```json
{
  "source": "mock",
  "generatedAt": "2026-12-31T06:20:00.000Z",
  "product": {
    "id": "prod_1005",
    "shopifyId": "gid://shopify/Product/8429103847105",
    "title": "Handcrafted Walnut Desk Organizer with Brass Tray",
    "handle": "handcrafted-walnut-desk-organizer-brass-tray",
    "vendor": "Northwood Goods",
    "productType": "Office Accessories",
    "productStatus": "ACTIVE",
    "featuredImageUrl": "https://cdn.shopify.com/demo/walnut-organizer-front.jpg",
    "descriptionHtml": "<p>Keep your workspace clutter-free...</p><ul><li>Solid American black walnut</li></ul>",
    "descriptionText": "Keep your workspace clutter-free... Solid American black walnut",
    "score": 90,
    "status": "warning",
    "issueCount": 1,
    "issues": [ /* same SeoIssue[] shape */ ],
    "checks": { /* same title, description, images shape */ },
    "recommendations": [
      "Add descriptive alt text to 1 remaining product image (walnut-organizer-side.jpg)."
    ],
    "updatedAt": "2026-12-28T10:15:00.000Z"
  }
}
```

---

### `PATCH /api/products/:id/seo`

Applies updated product **title**, **descriptionHtml**, and/or **image alt text (`images[]`)** to the product and returns the freshly re-scored SEO report.

**Path Parameters:**
- `id`: Product short `id` (e.g. `prod_1005`) or URL-encoded `shopifyId` (`gid%3A%2F%2Fshopify%2FProduct%2F8429103847105`).

**Request Body (`application/json`, max `256kb`):**
```json
{
  "title": "Handcrafted Walnut Desk Organizer with Brass Tray",
  "descriptionHtml": "<p>Keep your workspace clutter-free with solid American black walnut.</p><ul><li>FSC-certified hardwood</li><li>Brushed brass catchall tray</li></ul>",
  "images": [
    {
      "id": "24034948153531",
      "altText": "Side profile view of handcrafted walnut desk organizer with brass pen tray"
    }
  ]
}
```

**Validation Rules:**
- At least one of `title`, `descriptionHtml`, or non-empty `images` must be provided.
- `title` (when provided): must be a non-empty string after trimming, length `<= 255` chars.
- `descriptionHtml` (when provided): must be a string; `<script>` and `<style>` tags are rejected with `400 BAD_REQUEST`.
- `images` (when provided): must be a non-empty array of `{ id: string, altText: string }` objects:
  - `id` must be a non-empty string matching an image on the product (accepts either `checks.images.items[].id` or full `mediaId` GID).
  - `altText` must be a string, trimmed length `<= 512` chars.
- Unknown fields are ignored.

**Scope Check (live `"shopify"` mode):**
- All required scopes are checked **before** mutating anything:
  - `title` / `descriptionHtml` require `write_products` (`productUpdate(product: ProductUpdateInput!)`).
  - `images` requires `write_files` (or `write_themes`) because Admin GraphQL `2025-01` uses `fileUpdate(files: [FileUpdateInput!]!)` with `MediaImage` GIDs (`productUpdateMedia` was removed in `2025-01`).
- If a required scope is missing, returns `403 MISSING_WRITE_SCOPE` with guidance on which scope to grant and refresh.
- If a single `PATCH` sends both `title`/`descriptionHtml` **and** `images` and `productUpdate` succeeds before `fileUpdate` fails, the error response includes `details.productUpdated: true` and `details.failedStep: "images"` (cache still reflects the saved title/description).

**Sample Response (`200 OK`):**
```json
{
  "source": "shopify",
  "appliedTo": "shopify",
  "updatedAt": "2026-12-31T08:52:00.000Z",
  "product": {
    "id": "8429103847105",
    "shopifyId": "gid://shopify/Product/8429103847105",
    "title": "Handcrafted Walnut Desk Organizer with Brass Tray",
    "descriptionHtml": "<p>Keep your workspace clutter-free with solid American black walnut.</p><ul><li>FSC-certified hardwood</li><li>Brushed brass catchall tray</li></ul>",
    "descriptionText": "Keep your workspace clutter-free with solid American black walnut. FSC-certified hardwood Brushed brass catchall tray",
    "score": 90,
    "status": "warning",
    "issueCount": 1,
    "checks": { "title": { "status": "pass", "score": 35, "maxScore": 35 }, "description": { "status": "pass", "score": 35, "maxScore": 35 }, "images": { "status": "warning", "score": 20, "maxScore": 30 } },
    "recommendations": ["Add descriptive alt text to 1 missing product image (walnut-organizer-side.jpg)."],
    "updatedAt": "2026-12-31T08:52:00.000Z"
  }
}
```

**Possible Error Responses:**
- `400 BAD_REQUEST` — missing both fields, empty title, title `> 255` chars, non-string field, malformed JSON, or `<script>`/`<style>` in `descriptionHtml`.
- `403 MISSING_WRITE_SCOPE` — live Shopify token lacks `write_products`.
- `404 NOT_FOUND` — product ID does not exist.
- `422 SHOPIFY_USER_ERROR` — Shopify `productUpdate` returned `userErrors` (included in `error.details`).
- `502 SHOPIFY_API_ERROR` — Shopify GraphQL or network error.

---

### `POST /api/products/seo/bulk-update`

Applies SEO updates (**title**, **descriptionHtml**, and/or **image alt text**) across `1..250` products for the universal **Fix all** action.

**Request Body (`application/json`, max `2mb`):**
```json
{
  "updates": [
    {
      "id": "8429103847105",
      "title": "Handcrafted Walnut Desk Organizer with Brass Tray",
      "descriptionHtml": "<p>Solid American black walnut organizer with brass pen tray.</p>",
      "images": [
        {
          "id": "24034948153531",
          "altText": "Side profile view of handcrafted walnut desk organizer with brass pen tray"
        }
      ]
    }
  ]
}
```

**Validation & Safety Guarantees:**
- `updates` must be an array containing **`1` to `250`** items, each an object with a non-empty string `id` — otherwise returns `400 BAD_REQUEST` before any mutations run.
- In `"shopify"` mode, **all required scopes** across the entire batch (`write_products` if any item edits `title`/`descriptionHtml`; `write_files` if any item edits `images`) are checked **upfront** — returns `403 MISSING_WRITE_SCOPE` with zero mutations if any scope is missing.
- Items execute **sequentially** with gentle exponential backoff retries when Shopify reports throttling (`THROTTLED` / `429`).
- Errors on an individual product (`400`, `404`, `422`, `502`) are captured per item so one failure does not abort the rest of the batch.
- Cache is updated in-place as each product succeeds; every succeeded entry includes the freshly re-scored `ProductSeoDetail`.

**Response (`200 OK`):**
```json
{
  "source": "shopify",
  "appliedTo": "shopify",
  "total": 2,
  "succeeded": 1,
  "failed": 1,
  "results": [
    {
      "id": "8429103847105",
      "ok": true,
      "product": { "id": "8429103847105", "score": 100, "status": "pass" }
    },
    {
      "id": "8429103847999",
      "ok": false,
      "error": {
        "code": "NOT_FOUND",
        "message": "Product with id '8429103847999' was not found.",
        "details": null
      }
    }
  ]
}
```

**Top-Level Error Responses:**
- `400 BAD_REQUEST` — missing/empty/oversized `updates` array (`> 250`), invalid item wrapper (missing `id`), malformed JSON, or body `> 2mb`.
- `403 MISSING_WRITE_SCOPE` — live Shopify token is missing `write_products` and/or `write_files` required by the batch (zero mutations executed).
