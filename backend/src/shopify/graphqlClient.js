import { AppError } from "../errors.js";

const PRODUCTS_QUERY = `#graphql
  query FetchProductsForSeo($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          title
          handle
          vendor
          productType
          status
          updatedAt
          descriptionHtml
          media(first: 50) {
            edges {
              node {
                id
                mediaContentType
                alt
                ... on MediaImage {
                  image {
                    url
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

const ACCESS_SCOPES_QUERY = `#graphql
  query FetchAccessScopes {
    currentAppInstallation {
      accessScopes {
        handle
      }
    }
  }
`;

// Verified against live Shopify Admin GraphQL 2025-01 schema:
// productUpdate accepts (product: ProductUpdateInput!, media: [CreateMediaInput!])
const PRODUCT_UPDATE_MUTATION = `#graphql
  mutation UpdateProductSeo($product: ProductUpdateInput!) {
    productUpdate(product: $product) {
      product {
        id
        title
        descriptionHtml
        updatedAt
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// Verified against live Shopify Admin GraphQL 2025-01 schema:
// productUpdateMedia was removed in 2025-01; image alt updates use fileUpdate(files: [FileUpdateInput!]!)
// with MediaImage GIDs (requires write_files or write_themes scope).
const FILE_UPDATE_MUTATION = `#graphql
  mutation UpdateImageAltTexts($files: [FileUpdateInput!]!) {
    fileUpdate(files: $files) {
      files {
        id
        alt
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Extracts a URL-safe short ID from a Shopify GID.
 * Example: "gid://shopify/MediaImage/24034948153531" -> "24034948153531"
 * @param {string} gid
 * @returns {string}
 */
export function extractShortId(gid) {
  const value = String(gid || "").trim();
  const match = value.match(/\/([^/]+)$/);
  return match ? match[1] : value;
}

/**
 * Normalizes a Shopify GraphQL Product node into the internal product shape.
 * Prefers `media(first: 50)` MediaImage nodes (carrying `gid://shopify/MediaImage/...`
 * required by `fileUpdate` in 2025-01) and falls back to legacy `images` if absent.
 *
 * @param {object} node
 */
export function normalizeShopifyProduct(node) {
  const shopifyId = String(node?.id || "");
  const mediaEdges = node?.media?.edges;

  let images;
  if (Array.isArray(mediaEdges)) {
    images = mediaEdges
      .map((edge) => edge?.node)
      .filter(
        (m) =>
          m &&
          (m.mediaContentType === "IMAGE" || !m.mediaContentType) &&
          typeof m.id === "string"
      )
      .map((m, idx) => ({
        id: extractShortId(m.id),
        mediaId: m.id,
        url: typeof m.image?.url === "string" ? m.image.url : "",
        altText: typeof m.alt === "string" ? m.alt : "",
        position: idx + 1,
      }));
  } else {
    const imageEdges = node?.images?.edges || [];
    images = imageEdges.map((edge, idx) => {
      const img = edge?.node || {};
      const imgId = String(img.id || `img_${idx + 1}`);
      return {
        id: extractShortId(imgId),
        ...(imgId.startsWith("gid://shopify/MediaImage/")
          ? { mediaId: imgId }
          : {}),
        url: typeof img.url === "string" ? img.url : "",
        altText: typeof img.altText === "string" ? img.altText : "",
        position: idx + 1,
      };
    });
  }

  return {
    id: extractShortId(shopifyId),
    shopifyId,
    title: typeof node?.title === "string" ? node.title : "",
    handle: typeof node?.handle === "string" ? node.handle : "",
    vendor: typeof node?.vendor === "string" ? node.vendor : "",
    productType: typeof node?.productType === "string" ? node.productType : "",
    productStatus: String(node?.status || "ACTIVE").toUpperCase(),
    updatedAt: node?.updatedAt || new Date().toISOString(),
    descriptionHtml:
      typeof node?.descriptionHtml === "string" ? node.descriptionHtml : "",
    images,
  };
}

/**
 * Creates a Shopify Admin GraphQL client for product SEO audits and updates.
 * Never logs access tokens.
 *
 * @param {object} options
 * @param {string} options.storeDomain
 * @param {string} options.adminAccessToken
 * @param {string} [options.apiVersion="2025-01"]
 * @param {number} [options.maxProducts=0] 0 or omitted = fetch all products
 * @param {number} [options.pageSize=50]
 * @param {number} [options.timeoutMs=15000]
 * @param {number} [options.scopeCacheTtlMs=60000]
 * @param {typeof fetch} [options.fetchImpl=globalThis.fetch]
 * @param {() => number} [options.nowMsFn=Date.now]
 */
export function createShopifyGraphqlClient({
  storeDomain,
  adminAccessToken,
  apiVersion = "2025-01",
  maxProducts = 0,
  pageSize = 50,
  timeoutMs = 30000,
  scopeCacheTtlMs = 60000,
  fetchImpl = globalThis.fetch,
  nowMsFn = Date.now,
}) {
  const cleanDomain = String(storeDomain || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  const token = String(adminAccessToken || "").trim();

  if (!cleanDomain || !token) {
    throw new AppError(
      500,
      "SHOPIFY_CONFIG_ERROR",
      "Both SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_ACCESS_TOKEN are required for Shopify mode."
    );
  }

  if (typeof fetchImpl !== "function") {
    throw new AppError(
      500,
      "INTERNAL_ERROR",
      "No fetch implementation available for Shopify GraphQL client."
    );
  }

  const endpoint = `https://${cleanDomain}/admin/api/${apiVersion}/graphql.json`;

  let scopesCache = {
    handles: null,
    fetchedAtMs: 0,
  };

  async function executeGraphql(query, variables = {}) {
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": token,
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new AppError(
        502,
        "SHOPIFY_API_ERROR",
        `Failed to reach Shopify Admin GraphQL API: ${err.message}`,
        null
      );
    }

    if (!response.ok) {
      let detail = "";
      try {
        const rawErr = (await response.text()).trim();
        if (rawErr) {
          detail = rawErr.slice(0, 300);
        }
      } catch {
        // Ignore unreadable error body
      }
      throw new AppError(
        502,
        "SHOPIFY_API_ERROR",
        `Shopify Admin GraphQL API responded with HTTP ${response.status}${detail ? `: ${detail}` : "."}`,
        { status: response.status, detail }
      );
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new AppError(
        502,
        "SHOPIFY_API_ERROR",
        "Shopify Admin GraphQL API returned invalid JSON."
      );
    }

    if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
      throw new AppError(
        502,
        "SHOPIFY_API_ERROR",
        payload.errors[0]?.message || "Shopify Admin GraphQL returned errors.",
        payload.errors.map((e) => ({ message: e.message }))
      );
    }

    return payload?.data || {};
  }

  async function fetchProducts() {
    const products = [];
    let cursor = null;
    let hasNextPage = true;
    const hasLimit = Number.isFinite(maxProducts) && maxProducts > 0;

    while (hasNextPage && (!hasLimit || products.length < maxProducts)) {
      const first = hasLimit
        ? Math.min(pageSize, maxProducts - products.length)
        : pageSize;

      const data = await executeGraphql(PRODUCTS_QUERY, {
        first,
        after: cursor,
      });

      const connection = data?.products;
      if (!connection || !Array.isArray(connection.edges)) {
        throw new AppError(
          502,
          "SHOPIFY_API_ERROR",
          "Shopify Admin GraphQL response was missing data.products.edges."
        );
      }

      for (const edge of connection.edges) {
        if (edge?.node) {
          products.push(normalizeShopifyProduct(edge.node));
        }
      }

      hasNextPage = Boolean(connection.pageInfo?.hasNextPage);
      cursor = connection.pageInfo?.endCursor || null;
      if (!cursor) hasNextPage = false;
    }

    return products;
  }

  /**
   * Fetches granted Admin API access scopes via currentAppInstallation (cached).
   * @param {{refresh?: boolean}} [options]
   * @returns {Promise<string[]>}
   */
  async function fetchAccessScopes({ refresh = false } = {}) {
    const nowMs = nowMsFn();
    const isFresh =
      !refresh &&
      scopesCache.handles !== null &&
      scopeCacheTtlMs > 0 &&
      nowMs - scopesCache.fetchedAtMs < scopeCacheTtlMs;

    if (isFresh) {
      return [...scopesCache.handles];
    }

    const data = await executeGraphql(ACCESS_SCOPES_QUERY);
    const rawScopes = data?.currentAppInstallation?.accessScopes;
    if (!Array.isArray(rawScopes)) {
      throw new AppError(
        502,
        "SHOPIFY_API_ERROR",
        "Shopify Admin GraphQL response was missing data.currentAppInstallation.accessScopes."
      );
    }

    const handles = Array.from(
      new Set(
        rawScopes
          .map((item) => String(item?.handle || "").trim())
          .filter(Boolean)
      )
    ).sort();

    scopesCache = {
      handles,
      fetchedAtMs: nowMs,
    };

    return [...handles];
  }

  /**
   * Updates product title and/or descriptionHtml via Admin GraphQL productUpdate.
   * Requires write_products scope on the active token.
   *
   * @param {{shopifyId: string, title?: string, descriptionHtml?: string}} input
   */
  async function updateProductSeo({ shopifyId, title, descriptionHtml }) {
    const id = String(shopifyId || "").trim();
    if (!id) {
      throw new AppError(400, "BAD_REQUEST", "shopifyId is required.");
    }

    const productInput = { id };
    if (title !== undefined) {
      productInput.title = title;
    }
    if (descriptionHtml !== undefined) {
      productInput.descriptionHtml = descriptionHtml;
    }

    const data = await executeGraphql(PRODUCT_UPDATE_MUTATION, {
      product: productInput,
    });

    const result = data?.productUpdate;
    if (!result) {
      throw new AppError(
        502,
        "SHOPIFY_API_ERROR",
        "Shopify Admin GraphQL response was missing data.productUpdate."
      );
    }

    if (Array.isArray(result.userErrors) && result.userErrors.length > 0) {
      throw new AppError(
        422,
        "SHOPIFY_USER_ERROR",
        result.userErrors[0]?.message || "Shopify rejected the product update.",
        result.userErrors.map((e) => ({
          field: e.field || null,
          message: e.message || "Validation error",
        }))
      );
    }

    if (!result.product) {
      throw new AppError(
        502,
        "SHOPIFY_API_ERROR",
        "Shopify productUpdate did not return an updated product."
      );
    }

    return {
      id: result.product.id,
      title:
        typeof result.product.title === "string" ? result.product.title : "",
      descriptionHtml:
        typeof result.product.descriptionHtml === "string"
          ? result.product.descriptionHtml
          : "",
      updatedAt: result.product.updatedAt || new Date().toISOString(),
    };
  }

  /**
   * Updates image alt text via Admin GraphQL 2025-01 `fileUpdate`.
   * Requires `write_files` (or `write_themes`) scope and `MediaImage` GIDs.
   *
   * @param {{updates: Array<{mediaId: string, altText: string}>}} input
   */
  async function updateImageAltTexts({ updates }) {
    if (!Array.isArray(updates) || updates.length === 0) {
      throw new AppError(400, "BAD_REQUEST", "At least one image alt update is required.");
    }

    const files = updates.map((u) => {
      const mediaId = String(u?.mediaId || "").trim();
      if (!mediaId.startsWith("gid://shopify/MediaImage/")) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          `Image ID '${mediaId}' is not a valid Shopify MediaImage GID.`
        );
      }
      return {
        id: mediaId,
        alt: typeof u.altText === "string" ? u.altText : "",
      };
    });

    const data = await executeGraphql(FILE_UPDATE_MUTATION, { files });
    const result = data?.fileUpdate;
    if (!result) {
      throw new AppError(
        502,
        "SHOPIFY_API_ERROR",
        "Shopify Admin GraphQL response was missing data.fileUpdate."
      );
    }

    if (Array.isArray(result.userErrors) && result.userErrors.length > 0) {
      throw new AppError(
        422,
        "SHOPIFY_USER_ERROR",
        result.userErrors[0]?.message || "Shopify rejected the image alt-text update.",
        result.userErrors.map((e) => ({
          field: e.field || null,
          message: e.message || "Validation error",
        }))
      );
    }

    return Array.isArray(result.files)
      ? result.files.map((f) => ({
          id: f.id,
          alt: typeof f.alt === "string" ? f.alt : "",
        }))
      : [];
  }

  return {
    fetchProducts,
    fetchAccessScopes,
    updateProductSeo,
    updateImageAltTexts,
    endpoint,
  };
}
