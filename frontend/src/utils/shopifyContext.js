/**
 * Detect whether OptiProduct is running embedded inside Shopify Admin
 * and extract the active store domain from URL query parameters when available.
 */
function decodeBase64Url(value = '') {
  try {
    const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    return window.atob(padded);
  } catch {
    return '';
  }
}

export function extractDomainFromHost(hostParam = '') {
  if (!hostParam) return '';
  const decoded = decodeBase64Url(hostParam);
  if (!decoded) return '';

  // Modern Shopify Admin format: admin.shopify.com/store/<handle>
  const modernMatch = decoded.match(/admin\.shopify\.com\/store\/([a-z0-9-]+)/i);
  if (modernMatch?.[1]) {
    return `${modernMatch[1].toLowerCase()}.myshopify.com`;
  }

  // Legacy format: <store>.myshopify.com/admin
  const legacyMatch = decoded.match(/([a-z0-9-]+\.myshopify\.com)/i);
  if (legacyMatch?.[1]) {
    return legacyMatch[1].toLowerCase();
  }

  return '';
}

export function getStoreHandle(storeDomain = '') {
  const clean = String(storeDomain || '').trim().toLowerCase();
  if (/^[a-z0-9-]+\.myshopify\.com$/i.test(clean)) {
    return clean.replace(/\.myshopify\.com$/i, '');
  }
  if (/^[a-z0-9-]+$/i.test(clean) && clean !== 'shopify-store') {
    return clean;
  }
  const ctx = getShopifyContext();
  if (ctx.storeDomain) {
    return ctx.storeDomain.replace(/\.myshopify\.com$/i, '');
  }
  return '';
}

export function buildShopifyAdminProductUrl(storeDomain = '', shopifyProductId = '') {
  const handle = getStoreHandle(storeDomain);
  const numericId = String(shopifyProductId || '').split('/').pop();
  if (!handle || !/^\d+$/.test(numericId)) return null;
  return `https://admin.shopify.com/store/${handle}/products/${numericId}`;
}

export function getShopifyContext() {
  if (typeof window === 'undefined') {
    return {
      isEmbedded: false,
      inIframe: false,
      hasHostParam: false,
      host: '',
      shop: '',
      storeDomain: '',
    };
  }

  const params = new URLSearchParams(window.location.search);
  const host = (params.get('host') || '').trim();
  const shop = (params.get('shop') || '').trim().toLowerCase();

  let inIframe = false;
  try {
    inIframe = window.top !== window.self;
  } catch {
    // Accessing window.top across origins throws SecurityError -> definitely framed
    inIframe = true;
  }

  const shopDomain = /^[a-z0-9-]+\.myshopify\.com$/i.test(shop) ? shop : '';
  const hostDomain = extractDomainFromHost(host);
  const storeDomain = shopDomain || hostDomain || '';
  const hasHostParam = Boolean(host);
  const isEmbedded = inIframe || hasHostParam;

  return {
    isEmbedded,
    inIframe,
    hasHostParam,
    host,
    shop: shopDomain,
    storeDomain,
  };
}
