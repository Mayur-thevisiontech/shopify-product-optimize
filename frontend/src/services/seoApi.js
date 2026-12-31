import { MOCK_PRODUCTS, MOCK_STORE } from '../data/mockProducts.js';
import { evaluateProduct, inferArtVariant, normalizeStatus, stripHtml } from '../utils/seoRules.js';
import { getShopifyContext } from '../utils/shopifyContext.js';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const FORCE_MOCK = String(import.meta.env.VITE_USE_MOCK_DATA || '').toLowerCase() === 'true';

/**
 * Fetch JSON with timeout and structured API error metadata.
 */
async function requestJson(path, options = {}, timeoutMs = 60000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const authHeaders = {};
    if (
      typeof window !== 'undefined' &&
      typeof window.shopify?.idToken === 'function'
    ) {
      try {
        const token = await window.shopify.idToken();
        if (token) {
          authHeaders.Authorization = `Bearer ${token}`;
        }
      } catch {
        // Ignore when running outside an active Shopify Admin App Bridge session
      }
    }

    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...authHeaders,
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      let msg = `API responded with HTTP ${response.status}`;
      let code = `HTTP_${response.status}`;
      let details = null;
      try {
        const body = await response.json();
        if (body?.error?.message) msg = body.error.message;
        if (body?.error?.code) code = body.error.code;
        if (body?.error?.details) details = body.error.details;
      } catch {
        // Ignore invalid JSON error envelope
      }
      const err = new Error(msg);
      err.status = response.status;
      err.code = code;
      err.details = details;
      throw err;
    }
    return await response.json();
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Normalize a ProductSeoReport returned by docs/api-contract.md
 * so all UI components read a consistent contract shape.
 */
export function normalizeApiProduct(item) {
  const artVariant = inferArtVariant(item);
  const titleCheck = item.checks?.title || {};
  const descCheck = item.checks?.description || {};
  const imgCheck = item.checks?.images || {};

  const normalizedImages = (imgCheck.items || []).map((img, index) => ({
    id: img.id || `${item.id}-img-${index}`,
    mediaId: img.mediaId || null,
    url: img.url || '',
    filename: img.filename || `image-${index + 1}.jpg`,
    position: img.position ?? index + 1,
    angle: index % 3,
    altText: img.altText || '',
    hasAlt: Boolean(img.hasAlt ?? String(img.altText || '').trim()),
    status: normalizeStatus(img.status || (img.altText ? 'pass' : 'fail')),
    reason: img.reason || '',
    fixHint: img.fixHint || null,
    suggestedAlt:
      img.altText && img.status === 'pass'
        ? img.altText
        : `${item.title} — ${img.filename ? img.filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') : `view ${index + 1}`}`,
  }));

  return {
    id: item.id,
    shopifyId: item.shopifyId || item.id,
    title: item.title || '',
    handle: item.handle || '',
    sku: item.sku || '',
    vendor: item.vendor || 'Store Catalog',
    productType: item.productType || '',
    productStatus: item.productStatus || 'ACTIVE',
    price: item.price || '',
    artVariant,
    featuredImageUrl: item.featuredImageUrl || null,
    descriptionHtml: item.descriptionHtml || '',
    descriptionText: item.descriptionText || stripHtml(item.descriptionHtml || ''),
    score: Number.isFinite(item.score) ? Math.round(item.score) : 0,
    status: normalizeStatus(item.status),
    issueCount: item.issueCount ?? (item.issues || []).length,
    issues: Array.isArray(item.issues)
      ? item.issues.map((i) => ({ ...i, severity: normalizeStatus(i.severity) }))
      : [],
    checks: {
      title: {
        status: normalizeStatus(titleCheck.status),
        score: titleCheck.score ?? 0,
        maxScore: titleCheck.maxScore ?? 35,
        value: titleCheck.value ?? item.title ?? '',
        length: titleCheck.length ?? String(item.title || '').trim().length,
        optimalMin: titleCheck.optimalMin ?? 30,
        optimalMax: titleCheck.optimalMax ?? 60,
        hasExcessiveCaps: Boolean(titleCheck.hasExcessiveCaps),
        hasSpamSignals: Boolean(titleCheck.hasSpamSignals),
        reason: titleCheck.reason || '',
        fixHint: titleCheck.fixHint || null,
        issues: titleCheck.issues || [],
      },
      description: {
        status: normalizeStatus(descCheck.status),
        score: descCheck.score ?? 0,
        maxScore: descCheck.maxScore ?? 35,
        length: descCheck.length ?? 0,
        wordCount: descCheck.wordCount ?? 0,
        minLength: descCheck.minLength ?? 150,
        hasHtmlStructure: Boolean(descCheck.hasHtmlStructure),
        hasCleanMarkup: descCheck.hasCleanMarkup !== false,
        hasPlaceholderText: Boolean(descCheck.hasPlaceholderText),
        structureNotes: descCheck.structureNotes || [],
        reason: descCheck.reason || '',
        fixHint: descCheck.fixHint || null,
        issues: descCheck.issues || [],
      },
      images: {
        status: normalizeStatus(imgCheck.status),
        score: imgCheck.score ?? 0,
        maxScore: imgCheck.maxScore ?? 30,
        totalCount: imgCheck.totalCount ?? normalizedImages.length,
        presentCount: imgCheck.presentCount ?? normalizedImages.filter((i) => i.hasAlt).length,
        missingCount: imgCheck.missingCount ?? normalizedImages.filter((i) => !i.hasAlt).length,
        lowQualityCount: imgCheck.lowQualityCount ?? normalizedImages.filter((i) => i.hasAlt && i.status === 'warning').length,
        coveragePercent: imgCheck.coveragePercent ?? 0,
        reason: imgCheck.reason || '',
        fixHint: imgCheck.fixHint || null,
        items: normalizedImages,
        missingAltImages: normalizedImages.filter((i) => !i.hasAlt),
        issues: imgCheck.issues || [],
      },
    },
    recommendations: Array.isArray(item.recommendations) ? item.recommendations : [],
    updatedAt: item.updatedAt || new Date().toISOString(),
  };
}

function buildLocalDemoPayload() {
  const embeddedCtx = getShopifyContext();
  const products = MOCK_PRODUCTS.map((p) => {
    const evaluated = evaluateProduct(p);
    evaluated.checks.images.items = evaluated.checks.images.items.map((img, i) => ({
      ...img,
      suggestedAlt: p.images[i]?.suggestedAlt || img.suggestedAlt,
    }));
    return evaluated;
  });

  return {
    products,
    store: embeddedCtx.storeDomain
      ? { name: embeddedCtx.storeDomain, domain: embeddedCtx.storeDomain }
      : MOCK_STORE,
    source: 'demo',
    apiConnected: false,
    canWriteProducts: true, // Local demo mode supports in-memory saves
    canWriteFiles: true,
    grantedScopes: [],
    generatedAt: new Date().toISOString(),
    fallbackReason: null,
  };
}

export async function fetchSeoAudit({ refresh = false } = {}) {
  if (FORCE_MOCK) {
    await new Promise((r) => window.setTimeout(r, 220));
    return {
      ...buildLocalDemoPayload(),
      fallbackReason: 'VITE_USE_MOCK_DATA is enabled in frontend configuration.',
    };
  }

  try {
    const refreshParam = refresh ? '&refresh=true' : '';
    const [firstPage, healthData] = await Promise.all([
      requestJson(
        `/api/products/seo?limit=100&page=1&sort=score_asc${refreshParam}`,
        {},
        120000
      ),
      requestJson('/api/health', {}, 60000).catch(() => null),
    ]);

    const rawItems = Array.isArray(firstPage?.items) ? [...firstPage.items] : [];
    const totalPages = Math.max(firstPage?.pagination?.totalPages || 1, 1);

    if (totalPages > 1) {
      const restPages = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, i) =>
          requestJson(`/api/products/seo?limit=100&page=${i + 2}&sort=score_asc`)
        )
      );
      for (const pageData of restPages) {
        if (Array.isArray(pageData?.items)) {
          rawItems.push(...pageData.items);
        }
      }
    }

    const items = rawItems.map(normalizeApiProduct);
    const source = firstPage?.source === 'shopify' ? 'shopify' : 'backend-mock';
    const embeddedCtx = getShopifyContext();
    const apiDomain =
      healthData?.storeDomain || healthData?.shopDomain || healthData?.shop || '';
    const resolvedDomain =
      apiDomain ||
      embeddedCtx.storeDomain ||
      (healthData?.mode === 'shopify' ? 'shopify-store' : 'demo-catalog.myshopify.com');

    // Match docs/api-contract.md v1.1.0 health scope flags
    const grantedScopes = Array.isArray(healthData?.grantedScopes)
      ? healthData.grantedScopes
      : [];
    const canWriteProducts =
      typeof healthData?.canWriteProducts === 'boolean'
        ? healthData.canWriteProducts
        : source === 'backend-mock';
    const canWriteFiles =
      typeof healthData?.canWriteFiles === 'boolean'
        ? healthData.canWriteFiles
        : canWriteProducts;

    return {
      products: items,
      store: {
        name:
          healthData?.mode === 'shopify'
            ? resolvedDomain !== 'shopify-store'
              ? resolvedDomain
              : 'Connected Shopify Store'
            : 'Demo Store (Backend)',
        domain: resolvedDomain,
      },
      source,
      apiConnected: true,
      canWriteProducts,
      canWriteFiles,
      grantedScopes,
      generatedAt: firstPage?.generatedAt || new Date().toISOString(),
      fallbackReason: null,
    };
  } catch (err) {
    let fallbackReason = 'Backend API is not running yet. Showing local demo catalog.';
    if (err?.name === 'AbortError') {
      fallbackReason = 'Backend API timed out. Showing local demo catalog.';
    } else if (err?.status) {
      fallbackReason = `${err.message} (HTTP ${err.status}). Showing local demo catalog.`;
    }
    return {
      ...buildLocalDemoPayload(),
      fallbackReason,
    };
  }
}

export async function fetchProductDetail(productId) {
  if (FORCE_MOCK) return null;
  try {
    const data = await requestJson(`/api/products/${encodeURIComponent(productId)}/seo`, {}, 8000);
    if (!data?.product) return null;
    return normalizeApiProduct(data.product);
  } catch {
    return null;
  }
}

/**
 * Save updated product title and/or descriptionHtml via PATCH /api/products/:id/seo
 * (docs/api-contract.md v1.1.0), with local in-memory mock fallback when running
 * in offline frontend demo mode.
 */
export async function saveProductSeo(productId, payload, { sourceMode = 'demo', currentProduct = null } = {}) {
  const cleanPayload = {};
  if (payload.title !== undefined) cleanPayload.title = String(payload.title).trim();
  if (payload.descriptionHtml !== undefined) cleanPayload.descriptionHtml = String(payload.descriptionHtml);
  if (Array.isArray(payload.images) && payload.images.length > 0) {
    cleanPayload.images = payload.images.map((img) => ({
      id: img.id,
      altText: String(img.altText ?? '').trim(),
    }));
  }

  // Offline demo mode: evaluate and save in-memory without calling backend
  if (FORCE_MOCK || sourceMode === 'demo') {
    await new Promise((r) => window.setTimeout(r, 260));
    const base = currentProduct || {};
    const prevImgs = base.checks?.images?.items || base.images || [];
    const altPatchMap = new Map(
      (cleanPayload.images || []).map((img) => [img.id, img.altText])
    );
    const updatedImages = prevImgs.map((img) =>
      altPatchMap.has(img.id)
        ? { ...img, altText: altPatchMap.get(img.id) }
        : img
    );

    const evaluated = evaluateProduct({
      ...base,
      ...(cleanPayload.title !== undefined ? { title: cleanPayload.title } : {}),
      ...(cleanPayload.descriptionHtml !== undefined ? { descriptionHtml: cleanPayload.descriptionHtml } : {}),
      images: updatedImages,
      updatedAt: new Date().toISOString(),
    });
    // Preserve suggestedAlt labels
    evaluated.checks.images.items = evaluated.checks.images.items.map((img, i) => ({
      ...img,
      suggestedAlt: prevImgs[i]?.suggestedAlt || img.suggestedAlt,
    }));
    return {
      source: 'demo',
      appliedTo: 'demo',
      savedLocally: true,
      product: evaluated,
      updatedAt: evaluated.updatedAt,
    };
  }

  // Live API / backend-mock mode: NEVER swallow real 403/422/502 errors
  const data = await requestJson(
    `/api/products/${encodeURIComponent(productId)}/seo`,
    {
      method: 'PATCH',
      body: JSON.stringify(cleanPayload),
    },
    15000
  );

  const normalized = data?.product ? normalizeApiProduct(data.product) : null;
  return {
    source: data?.appliedTo || data?.source || (sourceMode === 'shopify' ? 'shopify' : 'mock'),
    appliedTo: data?.appliedTo || data?.source || (sourceMode === 'shopify' ? 'shopify' : 'mock'),
    savedLocally: false,
    product: normalized,
    updatedAt: data?.updatedAt || data?.generatedAt || new Date().toISOString(),
  };
}

/**
 * Bulk save SEO updates for a batch of products via POST /api/products/seo/bulk-update
 * (docs/api-contract.md v1.3.0), with full offline demo fallback applying
 * title, descriptionHtml, and images updates in memory.
 */
export async function bulkSaveProductSeo(updates, { sourceMode = 'demo', currentProducts = [] } = {}) {
  const cleanUpdates = (updates || []).map((u) => {
    const item = { id: u.id };
    if (u.title !== undefined) item.title = String(u.title).trim();
    if (u.descriptionHtml !== undefined) item.descriptionHtml = String(u.descriptionHtml);
    if (Array.isArray(u.images) && u.images.length > 0) {
      item.images = u.images.map((img) => ({
        id: img.id,
        altText: String(img.altText ?? '').trim().slice(0, 512),
      }));
    }
    return item;
  });

  // Offline demo mode: apply all updates locally and return contract-shaped results
  if (FORCE_MOCK || sourceMode === 'demo') {
    await new Promise((r) => window.setTimeout(r, 240));
    const productMap = new Map((currentProducts || []).map((p) => [p.id, p]));
    const results = cleanUpdates.map((upd) => {
      const base = productMap.get(upd.id);
      if (!base) {
        return { id: upd.id, ok: false, error: { code: 'NOT_FOUND', message: 'Product not found in demo catalog.' } };
      }
      const prevImgs = base.checks?.images?.items || base.images || [];
      const altPatchMap = new Map((upd.images || []).map((img) => [img.id, img.altText]));
      const nextImages = prevImgs.map((img) =>
        altPatchMap.has(img.id) ? { ...img, altText: altPatchMap.get(img.id) } : img
      );
      const evaluated = evaluateProduct({
        ...base,
        ...(upd.title !== undefined ? { title: upd.title } : {}),
        ...(upd.descriptionHtml !== undefined ? { descriptionHtml: upd.descriptionHtml } : {}),
        images: nextImages,
        updatedAt: new Date().toISOString(),
      });
      evaluated.checks.images.items = evaluated.checks.images.items.map((img, i) => ({
        ...img,
        suggestedAlt: prevImgs[i]?.suggestedAlt || img.suggestedAlt,
      }));
      return { id: upd.id, ok: true, product: evaluated };
    });

    const succeeded = results.filter((r) => r.ok).length;
    return {
      source: 'demo',
      appliedTo: 'demo',
      updatedAt: new Date().toISOString(),
      results,
      summary: {
        total: results.length,
        succeeded,
        failed: results.length - succeeded,
      },
    };
  }

  // Live API / backend-mock mode
  const data = await requestJson(
    '/api/products/seo/bulk-update',
    {
      method: 'POST',
      body: JSON.stringify({ updates: cleanUpdates }),
    },
    45000
  );

  const rawResults = Array.isArray(data?.results) ? data.results : [];
  const results = rawResults.map((r) => ({
    id: r.id,
    ok: Boolean(r.ok ?? r.success ?? (!r.error && r.product)),
    product: r.product ? normalizeApiProduct(r.product) : null,
    error: r.error || null,
  }));
  const succeeded = data?.summary?.succeeded ?? results.filter((r) => r.ok).length;
  const failed = data?.summary?.failed ?? results.filter((r) => !r.ok).length;

  return {
    source: data?.appliedTo || data?.source || (sourceMode === 'shopify' ? 'shopify' : 'mock'),
    appliedTo: data?.appliedTo || data?.source || (sourceMode === 'shopify' ? 'shopify' : 'mock'),
    updatedAt: data?.updatedAt || new Date().toISOString(),
    results,
    summary: {
      total: data?.summary?.total ?? results.length,
      succeeded,
      failed,
    },
  };
}
