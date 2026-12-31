import { evaluateDescription, evaluateImages, evaluateTitle, stripHtml } from './seoRules.js';

const ACRONYMS = new Set([
  'USB', 'USB-C', 'LED', 'LCD', 'OLED', 'HDMI', 'WIFI', 'ANC', 'SPF', 'BPA',
  'UV', 'HD', '4K', 'RGB', 'PBT', 'DIY', 'XL', 'XXL', 'XS', 'SM', 'MD', 'LG',
  'USA', 'UK', 'EU', 'OZ', 'ML', 'MM', 'CM', 'ATM', 'SKU', 'FAQ', 'PRO', 'TV',
]);

const MINOR_WORDS = new Set(['and', 'or', 'for', 'the', 'of', 'in', 'on', 'to', 'with', 'a', 'an', 'at', 'by']);

const PROMO_PATTERNS = [
  /\b(buy now|free shipping|best seller|hot deal|100% guaranteed|limited time|act now|huge sale|on sale|new arrival)\b/gi,
  /\bSKU[-_\s]?[A-Z0-9]{2,}\b/gi,
  /\b\d{6,}\b/g,
];

function toSmartTitleCase(text) {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      const stripped = word.replace(/[^A-Za-z0-9-]/g, '');
      const upper = stripped.toUpperCase();
      if (ACRONYMS.has(upper)) return word.toUpperCase();
      // Preserve measurements like 12oz, 22L, 38mm
      if (/^\d+(oz|ml|mm|cm|in|l|g|kg|lb)$/i.test(stripped)) return word;
      const lower = word.toLowerCase();
      if (index > 0 && MINOR_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function deduplicateRepeatedWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const seen = new Map();
  const kept = [];
  for (const word of words) {
    const key = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (key.length > 3) {
      const count = seen.get(key) || 0;
      if (count >= 2) continue;
      seen.set(key, count + 1);
    }
    kept.push(word);
  }
  return kept.join(' ');
}

function trimToMaxLength(text, maxLen = 60) {
  const value = text.trim();
  if (value.length <= maxLen) return value;
  const slice = value.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= 28 ? slice.slice(0, lastSpace) : slice;
  return cut.replace(/[\s\-—–,&/:;]+$/, '').replace(/\b(and|or|for|with|the|of|in|on|to)$/i, '').replace(/[\s\-—–,&/:;]+$/, '');
}

/**
 * Generate a realistic, editable 30–60 character SEO-friendly product title
 * using only existing product fields (never invents unverifiable claims).
 */
export function generateTitleSuggestion(product = {}) {
  let title = String(product.title || '').trim();
  const vendor = String(product.vendor || '').trim();
  const productType = String(product.productType || '').trim();

  if (!title) {
    const fallbackParts = [vendor, productType || 'Product'].filter(Boolean);
    title = fallbackParts.join(' — ');
  }

  // Remove hype/promo/SKU tokens and excessive punctuation
  for (const re of PROMO_PATTERNS) {
    title = title.replace(re, ' ');
  }
  title = title
    .replace(/[!?$]{2,}/g, '')
    .replace(/[!?]+$/g, '')
    .replace(/\s*[-—–|:]\s*$/g, '')
    .replace(/\s*[-—–|:]\s*[-—–|:]\s*/g, ' — ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Normalize excessive uppercase titles to clean Title Case
  const letters = title.replace(/[^A-Za-z]/g, '');
  const upperCount = letters.replace(/[^A-Z]/g, '').length;
  if (letters.length >= 8 && upperCount / letters.length > 0.5) {
    title = toSmartTitleCase(title);
  } else {
    // Also normalize individual ALL-CAPS non-acronym words
    title = title
      .split(/\s+/)
      .map((w) => {
        const clean = w.replace(/[^A-Za-z-]/g, '');
        if (clean.length >= 4 && clean === clean.toUpperCase() && !ACRONYMS.has(clean)) {
          return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
        }
        return w;
      })
      .join(' ');
  }

  title = deduplicateRepeatedWords(title);

  // If too short, enrich using only real existing product metadata
  if (title.length < 30 && productType && !title.toLowerCase().includes(productType.toLowerCase())) {
    const candidate = `${title} — ${productType}`;
    if (candidate.length <= 60) title = candidate;
  }

  if (title.length < 30 && vendor && !title.toLowerCase().includes(vendor.toLowerCase())) {
    const candidate = `${title} | ${vendor}`;
    if (candidate.length <= 60) title = candidate;
  }

  if (title.length < 30) {
    const candidate = `${title} — Everyday Essential`;
    title = candidate.length <= 60 ? candidate : trimToMaxLength(candidate, 60);
  }

  if (title.length > 60) {
    title = trimToMaxLength(title, 60);
  }

  return title.trim();
}

function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function cleanExistingDescriptionHtml(rawHtml = '') {
  return String(rawHtml || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<h1(\b[^>]*)>/gi, '<h2$1>')
    .replace(/<\/h1>/gi, '</h2>')
    .replace(/\s+style\s*=\s*["'][^"']*["']/gi, '')
    .replace(/\s+class\s*=\s*["']Mso[^"']*["']/gi, '')
    .trim();
}

/**
 * Generate a clean, structured HTML description draft template using only
 * existing product fields + existing description text. Marked clearly in the UI
 * as a template to review before saving.
 */
export function generateDescriptionSuggestion(product = {}) {
  const title = String(product.title || 'This product').trim();
  const vendor = String(product.vendor || '').trim();
  const productType = String(product.productType || '').trim();
  const rawHtml = String(product.descriptionHtml || '').trim();
  const plain = stripHtml(rawHtml);

  const hasNestedH1 = /<h1\b[^>]*>/i.test(rawHtml);
  const hasBadMarkup = /<(script|style)\b[^>]*>/i.test(rawHtml) || /style\s*=\s*["'][^"']*(font-family|mso-)/i.test(rawHtml);
  const hasListOrHeadings = /<(ul|ol|h[23])\b[^>]*>/i.test(rawHtml);

  // If the product already has substantial copy and only needs cleanup/formatting:
  if (plain.length >= 150 && (hasNestedH1 || hasBadMarkup)) {
    let cleaned = cleanExistingDescriptionHtml(rawHtml);
    if (!/<(p|ul|ol|h[23])\b/i.test(cleaned)) {
      cleaned = `<p>${escapeHtml(plain)}</p>`;
    }
    return cleaned;
  }

  // Long unformatted wall of text -> break into clean paragraph + bullet list
  if (plain.length >= 180 && !hasListOrHeadings) {
    const sentences = plain
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const intro = sentences.slice(0, 2).join(' ') || plain;
    const extras = sentences.slice(2, 6);
    const bullets =
      extras.length > 0
        ? extras.map((s) => `  <li>${escapeHtml(s.replace(/\.$/, ''))}</li>`).join('\n')
        : [
            productType ? `  <li>Category: ${escapeHtml(productType)}</li>` : null,
            vendor ? `  <li>Brand: ${escapeHtml(vendor)}</li>` : null,
          ]
            .filter(Boolean)
            .join('\n');

    return [
      `<p>${escapeHtml(intro)}</p>`,
      '<h3>Key details</h3>',
      '<ul>',
      bullets,
      '</ul>',
    ].join('\n');
  }

  // Missing or short description -> structured draft template grounded in existing metadata
  const introBase =
    plain.length > 0
      ? `${escapeHtml(plain.replace(/\.*$/, ''))}. `
      : '';
  const vendorPhrase = vendor ? ` from ${escapeHtml(vendor)}` : '';

  const bullets = [
    `  <li>Product: ${escapeHtml(title)}</li>`,
    vendor ? `  <li>Brand / Vendor: ${escapeHtml(vendor)}</li>` : null,
    productType ? `  <li>Category: ${escapeHtml(productType)}</li>` : null,
    '  <li>Add confirmed specifications, sizing, or material details before publishing</li>',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    `<p>${introBase}Overview for ${escapeHtml(title)}${vendorPhrase}${productType ? ` (${escapeHtml(productType)})` : ''}. Review and update this draft with verified product features, sizing, materials, and care guidance before saving.</p>`,
    '<h3>Product details</h3>',
    '<ul>',
    bullets,
    '</ul>',
  ].join('\n');
}

/**
 * Build deterministic, zero-hallucination bulk SEO fix payloads for all
 * products that currently have at least one non-passing check in the selected
 * categories. Already-passing fields are never modified.
 */
export function buildFixAllPlan(
  products = [],
  { fixTitles = true, fixDescriptions = true, fixImages = true } = {}
) {
  const entries = [];
  let titleCount = 0;
  let descriptionCount = 0;
  let imageProductCount = 0;
  let imageAltCount = 0;

  for (const product of products) {
    const titleCheck = product.checks?.title;
    const descCheck = product.checks?.description;
    const imgCheck = product.checks?.images;

    const payload = { id: product.id };
    let changesTitle = false;
    let changesDescription = false;
    let imageFixes = [];

    if (fixTitles && titleCheck && titleCheck.status !== 'pass') {
      const suggested = generateTitleSuggestion(product);
      if (suggested && suggested !== product.title) {
        payload.title = suggested;
        changesTitle = true;
        titleCount += 1;
      }
    }

    if (fixDescriptions && descCheck && descCheck.status !== 'pass') {
      const suggested = generateDescriptionSuggestion(product);
      if (suggested && suggested !== (product.descriptionHtml || '')) {
        payload.descriptionHtml = suggested;
        changesDescription = true;
        descriptionCount += 1;
      }
    }

    if (fixImages && imgCheck && imgCheck.status !== 'pass' && Array.isArray(imgCheck.items)) {
      imageFixes = imgCheck.items
        .filter((img) => img.status !== 'pass' && String(img.suggestedAlt || '').trim())
        .map((img) => ({
          id: img.id,
          altText: String(img.suggestedAlt).trim().slice(0, 512),
        }));

      if (imageFixes.length > 0) {
        payload.images = imageFixes;
        imageProductCount += 1;
        imageAltCount += imageFixes.length;
      }
    }

    if (!changesTitle && !changesDescription && imageFixes.length === 0) {
      continue;
    }

    // Estimate before -> after score locally
    const nextTitleCheck = changesTitle ? evaluateTitle(payload.title) : titleCheck;
    const nextDescCheck = changesDescription
      ? evaluateDescription(payload.descriptionHtml)
      : descCheck;

    let nextImgCheck = imgCheck;
    if (imageFixes.length > 0) {
      const altMap = new Map(imageFixes.map((i) => [i.id, i.altText]));
      const nextItems = imgCheck.items.map((img) =>
        altMap.has(img.id) ? { ...img, altText: altMap.get(img.id) } : img
      );
      nextImgCheck = evaluateImages(nextItems);
    }

    const projectedScore = Math.max(
      0,
      Math.min(100, (nextTitleCheck?.score ?? 0) + (nextDescCheck?.score ?? 0) + (nextImgCheck?.score ?? 0))
    );

    entries.push({
      productId: product.id,
      productTitle: product.title,
      currentScore: product.score,
      projectedScore,
      delta: projectedScore - product.score,
      changesTitle,
      changesDescription,
      imageFixCount: imageFixes.length,
      payload,
    });
  }

  return {
    entries,
    counts: {
      products: entries.length,
      titles: titleCount,
      descriptions: descriptionCount,
      imageProducts: imageProductCount,
      imageAlts: imageAltCount,
    },
  };
}
