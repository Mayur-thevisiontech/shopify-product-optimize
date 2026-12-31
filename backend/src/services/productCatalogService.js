import { MOCK_PRODUCTS } from "../data/mockProducts.js";
import { AppError } from "../errors.js";
import {
  buildSeoSummary,
  evaluateProductSeo,
  filterSortPaginateReports,
} from "../seo/scorer.js";
import { createShopifyGraphqlClient } from "../shopify/graphqlClient.js";

const MOCK_GRANTED_SCOPES = ["read_products", "write_products", "write_files"];
const DISALLOWED_HTML_TAG_RE = /<\s*\/?\s*(script|style)\b/i;
const MAX_TITLE_LENGTH = 255;
const MAX_ALT_TEXT_LENGTH = 512;
const MAX_BULK_UPDATE_ITEMS = 250;

function isThrottledError(err) {
  if (!err) return false;
  if (err.details?.status === 429) return true;
  if (err.details?.cause?.status === 429) return true;
  return /\b(throttled|rate.?limit|http\s*429|status\s*429)\b/i.test(
    String(err.message || "")
  );
}

function cloneProduct(product) {
  return {
    ...product,
    images: Array.isArray(product?.images)
      ? product.images.map((img) => ({ ...img }))
      : [],
  };
}

/**
 * Validates and normalizes the PATCH /api/products/:id/seo request body.
 * Accepts `{ title?: string, descriptionHtml?: string, images?: Array<{ id: string, altText: string }> }`.
 *
 * @param {unknown} body
 * @returns {{title?: string, descriptionHtml?: string, images?: Array<{id: string, altText: string}>}}
 */
export function validateSeoUpdatePayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Request body must be a JSON object with 'title', 'descriptionHtml', and/or 'images'."
    );
  }

  const hasTitle =
    Object.prototype.hasOwnProperty.call(body, "title") &&
    body.title !== undefined;
  const hasDescription =
    Object.prototype.hasOwnProperty.call(body, "descriptionHtml") &&
    body.descriptionHtml !== undefined;
  const hasImages =
    Object.prototype.hasOwnProperty.call(body, "images") &&
    body.images !== undefined;

  if (!hasTitle && !hasDescription && !hasImages) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Provide at least one field to update: 'title', 'descriptionHtml', or 'images'."
    );
  }

  const patch = {};

  if (hasTitle) {
    if (typeof body.title !== "string") {
      throw new AppError(400, "BAD_REQUEST", "'title' must be a string.");
    }
    const trimmedTitle = body.title.trim();
    if (trimmedTitle.length === 0) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "'title' cannot be empty or whitespace only."
      );
    }
    if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        `'title' must be ${MAX_TITLE_LENGTH} characters or fewer.`
      );
    }
    patch.title = trimmedTitle;
  }

  if (hasDescription) {
    if (typeof body.descriptionHtml !== "string") {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "'descriptionHtml' must be a string."
      );
    }
    if (DISALLOWED_HTML_TAG_RE.test(body.descriptionHtml)) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "'descriptionHtml' cannot contain <script> or <style> tags."
      );
    }
    patch.descriptionHtml = body.descriptionHtml;
  }

  if (hasImages) {
    if (!Array.isArray(body.images) || body.images.length === 0) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "'images' must be a non-empty array of { id, altText } objects."
      );
    }

    const deduped = new Map();
    for (let i = 0; i < body.images.length; i += 1) {
      const entry = body.images[i];
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          `images[${i}] must be an object with 'id' and 'altText'.`
        );
      }
      if (typeof entry.id !== "string" || entry.id.trim().length === 0) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          `images[${i}].id must be a non-empty string.`
        );
      }
      if (typeof entry.altText !== "string") {
        throw new AppError(
          400,
          "BAD_REQUEST",
          `images[${i}].altText must be a string.`
        );
      }
      const trimmedAlt = entry.altText.trim();
      if (trimmedAlt.length > MAX_ALT_TEXT_LENGTH) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          `images[${i}].altText must be ${MAX_ALT_TEXT_LENGTH} characters or fewer.`
        );
      }
      deduped.set(entry.id.trim(), trimmedAlt);
    }

    patch.images = Array.from(deduped.entries()).map(([id, altText]) => ({
      id,
      altText,
    }));
  }

  return patch;
}

/**
 * Coordinates product loading (mock or live Shopify GraphQL),
 * short-TTL caching, SEO evaluation, filtering, scope checks, and updates.
 */
export function createProductCatalogService({
  config,
  shopifyClient = null,
  mockProducts = MOCK_PRODUCTS,
  nowFn = () => new Date(),
  retryDelayMs = 500,
  maxThrottleRetries = 2,
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  const mode = config.mode === "shopify" ? "shopify" : "mock";
  const cacheTtlMs =
    typeof config.cacheTtlMs === "number" ? config.cacheTtlMs : 60000;

  // Service-local clone keeps mock PATCH updates isolated from module defaults
  const localMockProducts = mockProducts.map(cloneProduct);

  // Per-store { client, adminAccessToken, cache } map so one service instance
  // can safely serve multiple Shopify stores with isolated caches.
  const storeStates = new Map();

  if (mode === "shopify" && (shopifyClient || config.singleStoreConfigured)) {
    storeStates.set("__default__", {
      client: shopifyClient || createShopifyGraphqlClient(config.shopify),
      adminAccessToken: config.shopify?.adminAccessToken || "",
      cache: {
        products: null,
        fetchedAtMs: 0,
        generatedAt: null,
      },
    });
  }

  function getStoreState(storeContext = null) {
    if (storeContext?.storeDomain && storeContext?.adminAccessToken) {
      const key = String(storeContext.storeDomain).trim().toLowerCase();
      const existing = storeStates.get(key);
      if (existing && existing.adminAccessToken === storeContext.adminAccessToken) {
        return existing;
      }
      const nextState = {
        client: createShopifyGraphqlClient({
          ...config.shopify,
          storeDomain: key,
          adminAccessToken: storeContext.adminAccessToken,
        }),
        adminAccessToken: storeContext.adminAccessToken,
        cache: existing?.cache || {
          products: null,
          fetchedAtMs: 0,
          generatedAt: null,
        },
      };
      storeStates.set(key, nextState);
      return nextState;
    }

    const fallback = storeStates.get("__default__");
    if (fallback) {
      return fallback;
    }

    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Shopify session token is required. Open OptiProduct from Shopify Admin."
    );
  }

  async function loadProducts({ refresh = false, storeContext = null } = {}) {
    if (mode === "mock") {
      return {
        source: "mock",
        generatedAt: nowFn().toISOString(),
        products: localMockProducts,
      };
    }

    const state = getStoreState(storeContext);
    const nowMs = nowFn().getTime();
    const isCacheFresh =
      !refresh &&
      state.cache.products !== null &&
      cacheTtlMs > 0 &&
      nowMs - state.cache.fetchedAtMs < cacheTtlMs;

    if (isCacheFresh) {
      return {
        source: "shopify",
        generatedAt: state.cache.generatedAt,
        products: state.cache.products,
      };
    }

    const products = await state.client.fetchProducts();
    const generatedAt = nowFn().toISOString();
    state.cache = {
      products,
      fetchedAtMs: nowMs,
      generatedAt,
    };

    return {
      source: "shopify",
      generatedAt,
      products,
    };
  }

  /**
   * Returns granted scopes and whether product/file writes are permitted.
   * @param {{refresh?: boolean, allowFallback?: boolean, storeContext?: object|null}} [options]
   */
  async function getAccessInfo({
    refresh = false,
    allowFallback = false,
    storeContext = null,
  } = {}) {
    if (mode === "mock") {
      return {
        grantedScopes: [...MOCK_GRANTED_SCOPES],
        canWriteProducts: true,
        canWriteFiles: true,
      };
    }

    const state = getStoreState(storeContext);
    if (typeof state.client?.fetchAccessScopes !== "function") {
      return {
        grantedScopes: [],
        canWriteProducts: false,
        canWriteFiles: false,
      };
    }

    try {
      const grantedScopes = await state.client.fetchAccessScopes({ refresh });
      return {
        grantedScopes,
        canWriteProducts: grantedScopes.includes("write_products"),
        canWriteFiles:
          grantedScopes.includes("write_files") ||
          grantedScopes.includes("write_themes"),
      };
    } catch (err) {
      if (allowFallback) {
        return {
          grantedScopes: [],
          canWriteProducts: false,
          canWriteFiles: false,
        };
      }
      throw err;
    }
  }

  async function getSummary({ refresh = false, storeContext = null } = {}) {
    const { source, generatedAt, products } = await loadProducts({
      refresh,
      storeContext,
    });
    const reports = products.map((product) => evaluateProductSeo(product));
    return buildSeoSummary(reports, { source, generatedAt });
  }

  async function listProductsSeo({
    filters,
    page,
    limit,
    refresh = false,
    storeContext = null,
  }) {
    const { source, generatedAt, products } = await loadProducts({
      refresh,
      storeContext,
    });
    const reports = products.map((product) => evaluateProductSeo(product));
    const { items, pagination } = filterSortPaginateReports(reports, {
      filters,
      page,
      limit,
    });

    return {
      source,
      generatedAt,
      filters,
      pagination,
      items,
    };
  }

  async function getProductSeoById(
    rawId,
    { refresh = false, storeContext = null } = {}
  ) {
    const targetId = String(rawId || "").trim();
    if (!targetId) {
      throw new AppError(400, "BAD_REQUEST", "Product id is required.");
    }

    const { source, generatedAt, products } = await loadProducts({
      refresh,
      storeContext,
    });
    const product = products.find(
      (item) => item.id === targetId || item.shopifyId === targetId
    );

    if (!product) {
      throw new AppError(
        404,
        "NOT_FOUND",
        `Product with id '${targetId}' was not found.`
      );
    }

    return {
      source,
      generatedAt,
      product: evaluateProductSeo(product, { includeDescription: true }),
    };
  }

  function resolveImageUpdates(product, requestedImages, requireMediaGid) {
    const existingImages = Array.isArray(product.images) ? product.images : [];
    const resolved = [];

    for (const reqImg of requestedImages) {
      const idx = existingImages.findIndex(
        (img) =>
          img.id === reqImg.id ||
          (typeof img.mediaId === "string" && img.mediaId === reqImg.id)
      );
      if (idx === -1) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          `Image '${reqImg.id}' does not belong to product '${product.id}'.`
        );
      }

      const existing = existingImages[idx];
      if (requireMediaGid) {
        const mediaId =
          typeof existing.mediaId === "string" ? existing.mediaId : "";
        if (!mediaId.startsWith("gid://shopify/MediaImage/")) {
          throw new AppError(
            400,
            "BAD_REQUEST",
            `Image '${reqImg.id}' is missing a Shopify MediaImage GID required for fileUpdate.`
          );
        }
        resolved.push({ index: idx, mediaId, altText: reqImg.altText });
      } else {
        resolved.push({ index: idx, altText: reqImg.altText });
      }
    }

    return resolved;
  }

  async function runWithThrottleBackoff(fn, enabled) {
    if (!enabled) return fn();
    let attempt = 0;
    while (true) {
      try {
        return await fn();
      } catch (err) {
        if (attempt >= maxThrottleRetries || !isThrottledError(err)) {
          throw err;
        }
        const delay = retryDelayMs * 2 ** attempt;
        attempt += 1;
        if (delay > 0) {
          await sleepFn(delay);
        }
      }
    }
  }

  async function updateProductSeo(
    rawId,
    rawBody,
    {
      refresh = false,
      skipScopeCheck = false,
      useThrottleBackoff = false,
      storeContext = null,
    } = {}
  ) {
    const targetId = String(rawId || "").trim();
    if (!targetId) {
      throw new AppError(400, "BAD_REQUEST", "Product id is required.");
    }

    const patch = validateSeoUpdatePayload(rawBody);
    const hasProductFields =
      patch.title !== undefined || patch.descriptionHtml !== undefined;
    const hasImages = Array.isArray(patch.images) && patch.images.length > 0;

    if (mode === "mock") {
      const idx = localMockProducts.findIndex(
        (item) => item.id === targetId || item.shopifyId === targetId
      );
      if (idx === -1) {
        throw new AppError(
          404,
          "NOT_FOUND",
          `Product with id '${targetId}' was not found.`
        );
      }

      const existing = localMockProducts[idx];
      const nextImages = existing.images.map((img) => ({ ...img }));

      if (hasImages) {
        const resolvedImages = resolveImageUpdates(existing, patch.images, false);
        for (const item of resolvedImages) {
          nextImages[item.index].altText = item.altText;
        }
      }

      const updatedAt = nowFn().toISOString();
      const updated = {
        ...existing,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.descriptionHtml !== undefined
          ? { descriptionHtml: patch.descriptionHtml }
          : {}),
        images: nextImages,
        updatedAt,
      };
      localMockProducts[idx] = updated;

      return {
        source: "mock",
        appliedTo: "mock",
        updatedAt,
        product: evaluateProductSeo(updated, { includeDescription: true }),
      };
    }

    // Verify ALL required scopes BEFORE mutating anything
    if (!skipScopeCheck) {
      const access = await getAccessInfo({ refresh, storeContext });
      const missingScopes = [];
      if (hasProductFields && !access.canWriteProducts) {
        missingScopes.push("write_products");
      }
      if (hasImages && !access.canWriteFiles) {
        missingScopes.push("write_files");
      }
      if (missingScopes.length > 0) {
        const reason = missingScopes.includes("write_files")
          ? "Image alt-tag updates in Admin GraphQL 2025-01 use fileUpdate, which requires 'write_files'."
          : "Title and description updates require 'write_products'.";
        throw new AppError(
          403,
          "MISSING_WRITE_SCOPE",
          `Missing required Shopify scope(s): ${missingScopes.join(", ")}. ${reason} Grant the scope(s) in Shopify Partners/Dev Dashboard and refresh the Admin API token.`,
          { missingScopes, grantedScopes: access.grantedScopes }
        );
      }
    }

    const state = getStoreState(storeContext);
    const { products } = await loadProducts({ refresh: false, storeContext });
    const existingIdx = products.findIndex(
      (item) => item.id === targetId || item.shopifyId === targetId
    );
    if (existingIdx === -1) {
      throw new AppError(
        404,
        "NOT_FOUND",
        `Product with id '${targetId}' was not found.`
      );
    }

    const existing = products[existingIdx];
    const resolvedImages = hasImages
      ? resolveImageUpdates(existing, patch.images, true)
      : [];

    let updatedProduct = {
      ...existing,
      images: existing.images.map((img) => ({ ...img })),
    };
    let productUpdated = false;
    let updatedAt = existing.updatedAt;

    if (hasProductFields) {
      const shopifyResult = await runWithThrottleBackoff(
        () =>
          state.client.updateProductSeo({
            shopifyId: existing.shopifyId,
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            ...(patch.descriptionHtml !== undefined
              ? { descriptionHtml: patch.descriptionHtml }
              : {}),
          }),
        useThrottleBackoff
      );

      updatedAt = shopifyResult.updatedAt || nowFn().toISOString();
      updatedProduct = {
        ...updatedProduct,
        title:
          patch.title !== undefined ? shopifyResult.title : updatedProduct.title,
        descriptionHtml:
          patch.descriptionHtml !== undefined
            ? shopifyResult.descriptionHtml
            : updatedProduct.descriptionHtml,
        updatedAt,
      };
      productUpdated = true;

      // Persist product field updates into cache immediately even if image step later fails
      if (Array.isArray(state.cache.products)) {
        const nextProducts = [...state.cache.products];
        nextProducts[existingIdx] = updatedProduct;
        state.cache = {
          products: nextProducts,
          fetchedAtMs: nowFn().getTime(),
          generatedAt: updatedAt,
        };
      }
    }

    if (hasImages) {
      try {
        const updatedFiles = await runWithThrottleBackoff(
          () =>
            state.client.updateImageAltTexts({
              updates: resolvedImages.map((u) => ({
                mediaId: u.mediaId,
                altText: u.altText,
              })),
            }),
          useThrottleBackoff
        );

        const returnedAltById = new Map(
          updatedFiles.map((f) => [f.id, f.alt])
        );
        for (const item of resolvedImages) {
          const nextAlt = returnedAltById.has(item.mediaId)
            ? returnedAltById.get(item.mediaId)
            : item.altText;
          updatedProduct.images[item.index].altText = nextAlt;
        }
        updatedAt = nowFn().toISOString();
        updatedProduct.updatedAt = updatedAt;

        if (Array.isArray(state.cache.products)) {
          const nextProducts = [...state.cache.products];
          nextProducts[existingIdx] = updatedProduct;
          state.cache = {
            products: nextProducts,
            fetchedAtMs: nowFn().getTime(),
            generatedAt: updatedAt,
          };
        }
      } catch (err) {
        if (productUpdated) {
          const statusCode = err instanceof AppError ? err.statusCode : 502;
          const code = err instanceof AppError ? err.code : "SHOPIFY_API_ERROR";
          throw new AppError(
            statusCode,
            code,
            `Title/description saved, but image alt-tag update failed: ${err.message}`,
            {
              productUpdated: true,
              failedStep: "images",
              cause: err instanceof AppError ? err.details : null,
            }
          );
        }
        throw err;
      }
    }

    return {
      source: "shopify",
      appliedTo: "shopify",
      updatedAt,
      product: evaluateProductSeo(updatedProduct, { includeDescription: true }),
    };
  }

  /**
   * Applies SEO updates sequentially across 1..250 products with upfront scope
   * checks, gentle throttle backoff, per-item error isolation, and fresh re-scoring.
   *
   * @param {unknown} rawBody
   * @param {{refresh?: boolean}} [options]
   */
  async function bulkUpdateProductSeo(
    rawBody,
    { refresh = false, storeContext = null } = {}
  ) {
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Request body must be a JSON object with an 'updates' array."
      );
    }

    const updates = rawBody.updates;
    if (!Array.isArray(updates) || updates.length === 0) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "'updates' must be a non-empty array with 1 to 250 items."
      );
    }
    if (updates.length > MAX_BULK_UPDATE_ITEMS) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        `'updates' cannot exceed ${MAX_BULK_UPDATE_ITEMS} items per request.`
      );
    }

    for (let i = 0; i < updates.length; i += 1) {
      const entry = updates[i];
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          `updates[${i}] must be a JSON object with a non-empty string 'id'.`
        );
      }
      if (typeof entry.id !== "string" || entry.id.trim().length === 0) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          `updates[${i}].id must be a non-empty string.`
        );
      }
    }

    if (mode === "shopify") {
      const needsProductWrite = updates.some(
        (item) => item.title !== undefined || item.descriptionHtml !== undefined
      );
      const needsFileWrite = updates.some(
        (item) => Array.isArray(item.images) && item.images.length > 0
      );

      if (needsProductWrite || needsFileWrite) {
        const access = await getAccessInfo({ refresh, storeContext });
        const missingScopes = [];
        if (needsProductWrite && !access.canWriteProducts) {
          missingScopes.push("write_products");
        }
        if (needsFileWrite && !access.canWriteFiles) {
          missingScopes.push("write_files");
        }
        if (missingScopes.length > 0) {
          const reason = missingScopes.includes("write_files")
            ? "Image alt-tag updates in Admin GraphQL 2025-01 use fileUpdate, which requires 'write_files'."
            : "Title and description updates require 'write_products'.";
          throw new AppError(
            403,
            "MISSING_WRITE_SCOPE",
            `Missing required Shopify scope(s): ${missingScopes.join(", ")}. ${reason} Grant the scope(s) in Shopify Partners/Dev Dashboard and refresh the Admin API token.`,
            { missingScopes, grantedScopes: access.grantedScopes }
          );
        }
      }

      // Pre-load catalog once so the sequential batch reuses cache cleanly
      await loadProducts({ refresh: false, storeContext });
    }

    const results = [];
    let succeeded = 0;
    let failed = 0;

    for (const item of updates) {
      const id = item.id.trim();
      try {
        const updated = await updateProductSeo(id, item, {
          skipScopeCheck: true,
          useThrottleBackoff: true,
          storeContext,
        });
        succeeded += 1;
        results.push({
          id,
          ok: true,
          product: updated.product,
        });
      } catch (err) {
        failed += 1;
        results.push({
          id,
          ok: false,
          error: {
            code: err instanceof AppError ? err.code : "INTERNAL_ERROR",
            message:
              err instanceof Error
                ? err.message
                : "Unexpected error updating product.",
            details: err instanceof AppError ? err.details ?? null : null,
          },
        });
      }
    }

    return {
      source: mode,
      appliedTo: mode,
      total: updates.length,
      succeeded,
      failed,
      results,
    };
  }

  return {
    mode,
    getAccessInfo,
    getSummary,
    listProductsSeo,
    getProductSeoById,
    updateProductSeo,
    bulkUpdateProductSeo,
  };
}
