/**
 * Deterministic Shopify Product SEO Compatibility rules aligned with
 * docs/api-contract.md (v1.0.0):
 * - title: 0..35
 * - description: 0..35
 * - images (alt tags): 0..30
 * - overall status: "pass" | "warning" | "fail"
 */

export const TITLE_RULES = {
  minPass: 30,
  maxPass: 60,
  maxScore: 35,
};

export const DESC_RULES = {
  minLength: 150,
  wallTextLength: 400,
  maxScore: 35,
};

export const IMG_RULES = {
  maxScore: 30,
  minMeaningfulAlt: 10,
};

const ALLOWED_ACRONYMS = new Set([
  'USB', 'USB-C', 'LED', 'LCD', 'OLED', 'HDMI', 'WIFI', 'ANC', 'SPF', 'BPA',
  'UV', 'HD', '4K', 'RGB', 'PBT', 'DIY', 'XL', 'XXL', 'XS', 'SM', 'MD', 'LG',
  'USA', 'UK', 'EU', 'OZ', 'ML', 'MM', 'CM', 'ATM', 'SKU', 'FAQ', 'PRO',
]);

export function stripHtml(html = '') {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|br)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(text = '') {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function normalizeStatus(status) {
  if (status === 'warn') return 'warning';
  if (status === 'pass' || status === 'warning' || status === 'fail') return status;
  return 'warning';
}

export function statusCssClass(status) {
  const norm = normalizeStatus(status);
  return norm === 'warning' ? 'warn' : norm;
}

export function statusDisplayLabel(status) {
  const norm = normalizeStatus(status);
  if (norm === 'pass') return 'Pass';
  if (norm === 'warning') return 'Warning';
  return 'Fail';
}

function hasExcessiveCaps(title) {
  const letters = title.replace(/[^A-Za-z]/g, '');
  if (letters.length >= 8) {
    const upper = letters.replace(/[^A-Z]/g, '').length;
    if (upper / letters.length > 0.5) return true;
  }
  const capsWords = title
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z-]/g, ''))
    .filter((w) => w.length >= 4 && w === w.toUpperCase() && !ALLOWED_ACRONYMS.has(w));
  return capsWords.length >= 2;
}

function hasSpamSignals(title) {
  if (/[!?$]{2,}/.test(title)) return true;
  if (/\b(buy now|free shipping|best seller|hot deal|100% guaranteed|limited time|act now|huge sale)\b/i.test(title)) {
    return true;
  }
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3);
  const counts = {};
  for (const w of words) {
    counts[w] = (counts[w] || 0) + 1;
    if (counts[w] >= 3) return true;
  }
  return false;
}

export function evaluateTitle(title = '') {
  const value = String(title || '').trim();
  const length = value.length;
  const issues = [];

  if (length === 0) {
    issues.push({
      code: 'title_missing',
      category: 'title',
      severity: 'fail',
      label: 'Missing product title',
      message: 'Product title is empty; search engines cannot index or display it.',
      fixHint: 'Write a 30–60 character title combining product name, material, and key differentiator.',
    });
    return {
      status: 'fail',
      score: 0,
      maxScore: 35,
      value: '',
      length: 0,
      optimalMin: 30,
      optimalMax: 60,
      hasExcessiveCaps: false,
      hasSpamSignals: false,
      reason: 'Product title is missing.',
      fixHint: issues[0].fixHint,
      issues,
    };
  }

  let score = 35;
  if (length < TITLE_RULES.minPass) {
    score -= length < 15 ? 15 : 10;
    issues.push({
      code: 'title_too_short',
      category: 'title',
      severity: 'warning',
      label: 'Title too short',
      message: `Title is ${length} chars (recommended 30–60 chars). Short titles miss descriptive search terms.`,
      fixHint: 'Add material, size, color, or primary use case so shoppers and Google understand the product.',
    });
  } else if (length > TITLE_RULES.maxPass) {
    score -= length > 75 ? 15 : 10;
    issues.push({
      code: 'title_too_long',
      category: 'title',
      severity: 'warning',
      label: 'Title too long',
      message: `Title is ${length} chars (recommended 30–60 chars). Search engines typically truncate past ~60 chars.`,
      fixHint: 'Move SKUs, extra specs, or secondary attributes into the description or variant labels.',
    });
  }

  const caps = hasExcessiveCaps(value);
  if (caps) {
    score -= 10;
    issues.push({
      code: 'title_excessive_caps',
      category: 'title',
      severity: 'warning',
      label: 'Excessive capitalization',
      message: 'Title contains heavy ALL-CAPS text, which reduces readability in search results.',
      fixHint: 'Convert uppercase words to standard Title Case (keeping short acronyms like USB or SPF).',
    });
  }

  const spam = hasSpamSignals(value);
  if (spam) {
    score -= 10;
    issues.push({
      code: 'title_spam',
      category: 'title',
      severity: 'warning',
      label: 'Promotional or spam signal',
      message: 'Contains promotional phrases, repeated punctuation, or repetitive keywords.',
      fixHint: 'Remove hype phrases like "BEST SELLER!!" and keep concise, factual product descriptors.',
    });
  }

  score = Math.max(0, Math.min(35, Math.round(score)));
  const status = issues.some((i) => i.severity === 'fail')
    ? 'fail'
    : issues.length > 0
    ? 'warning'
    : 'pass';

  return {
    status,
    score,
    maxScore: 35,
    value,
    length,
    optimalMin: 30,
    optimalMax: 60,
    hasExcessiveCaps: caps,
    hasSpamSignals: spam,
    reason:
      issues.length === 0
        ? `Title length (${length} chars) is within the optimal 30–60 character range with clean casing.`
        : issues.map((i) => i.message).join(' '),
    fixHint: issues[0]?.fixHint || null,
    issues,
  };
}

export function evaluateDescription(descriptionHtml = '') {
  const raw = String(descriptionHtml || '').trim();
  const plainText = stripHtml(raw);
  const length = plainText.length;
  const wordCount = countWords(plainText);
  const hasScriptsOrStyles = /<(script|style)\b[^>]*>/i.test(raw);
  const hasInlineStyleJunk = /style\s*=\s*["'][^"']*(font-family|mso-)/i.test(raw);
  const hasNestedH1 = /<h1\b[^>]*>/i.test(raw);
  const hasPlaceholderText = /\b(lorem ipsum|placeholder text|tbd|coming soon)\b/i.test(plainText);
  const hasHtmlStructure = /<(p|ul|ol|li|h[2-6])\b[^>]*>/i.test(raw) || /\n\s*\n/.test(raw);
  const hasCleanMarkup = !hasScriptsOrStyles && !hasInlineStyleJunk && !hasNestedH1;
  const issues = [];
  const structureNotes = [];

  if (length === 0) {
    issues.push({
      code: 'description_missing',
      category: 'description',
      severity: 'fail',
      label: 'Missing description',
      message: 'Description is empty after stripping HTML. Search engines have no copy to index.',
      fixHint: 'Add at least 150 characters covering product benefits, materials, sizing, and care details.',
    });
    return {
      status: 'fail',
      score: 0,
      maxScore: 35,
      length: 0,
      wordCount: 0,
      minLength: 150,
      hasHtmlStructure: false,
      hasCleanMarkup: true,
      hasPlaceholderText: false,
      structureNotes: ['No description copy found.'],
      reason: 'Product description is missing.',
      fixHint: issues[0].fixHint,
      issues,
    };
  }

  let score = 35;

  if (length < DESC_RULES.minLength) {
    score -= length < 80 ? 18 : 12;
    issues.push({
      code: 'description_too_short',
      category: 'description',
      severity: 'warning',
      label: 'Description too short',
      message: `Description has ${length} characters (${wordCount} words); recommended minimum is ${DESC_RULES.minLength} chars.`,
      fixHint: 'Expand with a concise overview paragraph and 3–5 bullet points covering dimensions, materials, and care.',
    });
  }

  const structureProblems = [];
  if (length >= DESC_RULES.wallTextLength && !hasHtmlStructure) {
    structureProblems.push('Long block of text (400+ chars) with no paragraph or list formatting.');
  }
  if (hasNestedH1) {
    structureProblems.push('Contains an <h1> tag inside description HTML (use <h2> or <h3> instead).');
  }
  if (hasScriptsOrStyles) {
    structureProblems.push('Contains embedded <script> or <style> tags.');
  }
  if (hasInlineStyleJunk) {
    structureProblems.push('Contains pasted inline font-family / Office styling.');
  }
  if (hasPlaceholderText) {
    structureProblems.push('Contains placeholder copy (e.g. lorem ipsum or TBD).');
  }

  if (structureProblems.length > 0) {
    score -= 10;
    issues.push({
      code: 'description_poor_structure',
      category: 'description',
      severity: 'warning',
      label: 'Structure or markup issue',
      message: structureProblems.join(' '),
      fixHint: 'Use clean semantic <p>, <h2>/<h3>, and <ul> elements without inline styles or nested <h1> tags.',
    });
  }

  if (hasHtmlStructure && hasCleanMarkup && !hasPlaceholderText) {
    const parts = [];
    if (/<p\b/i.test(raw)) parts.push('paragraphs');
    if (/<(ul|ol)\b/i.test(raw)) parts.push('bullet list');
    if (/<h[23]\b/i.test(raw)) parts.push('subheadings');
    structureNotes.push(
      parts.length > 0
        ? `Clean semantic HTML with ${parts.join(', ')}.`
        : 'Readable plain-text spacing detected.'
    );
  } else {
    structureNotes.push(...structureProblems);
  }

  score = Math.max(0, Math.min(35, Math.round(score)));
  const status = issues.some((i) => i.severity === 'fail')
    ? 'fail'
    : issues.length > 0
    ? 'warning'
    : 'pass';

  return {
    status,
    score,
    maxScore: 35,
    length,
    wordCount,
    minLength: 150,
    hasHtmlStructure,
    hasCleanMarkup,
    hasPlaceholderText,
    structureNotes,
    reason:
      issues.length === 0
        ? `Description has ${length} characters (${wordCount} words) of clean, well-structured content.`
        : issues.map((i) => i.message).join(' '),
    fixHint: issues[0]?.fixHint || null,
    issues,
  };
}

export function evaluateImageAlt(altText = '', filename = '') {
  const value = String(altText || '').trim();
  const baseName = String(filename || '').replace(/\.[^.]+$/, '').toLowerCase();

  if (!value) {
    return {
      hasAlt: false,
      status: 'fail',
      reason: 'Alt text is missing — invisible to image search and screen readers.',
      fixHint: `Describe what "${filename || 'this image'}" shows: product name, color, and angle.`,
    };
  }

  const normalized = value.toLowerCase();
  const looksLikeFilename =
    /^(img|dsc|photo|image|screenshot|picture|product)[-_ ]?\d*$/i.test(value) ||
    normalized === baseName ||
    /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(value);

  if (looksLikeFilename) {
    return {
      hasAlt: true,
      status: 'warning',
      reason: 'Alt text looks like a filename or generic placeholder instead of a description.',
      fixHint: 'Replace with a concise natural phrase describing the visible product details.',
    };
  }

  if (value.length < IMG_RULES.minMeaningfulAlt) {
    return {
      hasAlt: true,
      status: 'warning',
      reason: `Alt text is very brief (${value.length} chars). Add color, material, or angle.`,
      fixHint: 'Aim for a clear 40–125 character description.',
    };
  }

  return {
    hasAlt: true,
    status: 'pass',
    reason: 'Descriptive alt text present.',
    fixHint: null,
  };
}

export function evaluateImages(images = []) {
  const list = Array.isArray(images) ? images : [];
  const issues = [];

  if (list.length === 0) {
    issues.push({
      code: 'images_missing',
      category: 'images',
      severity: 'warning',
      label: 'No product images',
      message: 'Product has 0 images; alt-tag coverage cannot be verified.',
      fixHint: 'Upload at least one high-resolution product photo with descriptive alt text.',
    });
    return {
      status: 'warning',
      score: 0,
      maxScore: 30,
      totalCount: 0,
      presentCount: 0,
      missingCount: 0,
      lowQualityCount: 0,
      coveragePercent: 0,
      reason: 'No product images found.',
      fixHint: issues[0].fixHint,
      items: [],
      missingAltImages: [],
      issues,
    };
  }

  const items = list.map((img, idx) => {
    const filename = img.filename || String(img.url || '').split('/').pop()?.split('?')[0] || `image-${idx + 1}.jpg`;
    const check = evaluateImageAlt(img.altText, filename);
    return {
      ...img,
      filename,
      position: img.position ?? idx + 1,
      altText: img.altText || '',
      hasAlt: check.hasAlt,
      status: check.status,
      reason: check.reason,
      fixHint: check.fixHint,
    };
  });

  const totalCount = items.length;
  const missingAltImages = items.filter((i) => !i.hasAlt);
  const missingCount = missingAltImages.length;
  const presentCount = totalCount - missingCount;
  const lowQualityCount = items.filter((i) => i.hasAlt && i.status === 'warning').length;
  const coveragePercent = Math.round((presentCount / totalCount) * 100);

  const rawScore = ((presentCount - lowQualityCount * 0.4) / totalCount) * 30;
  const score = Math.max(0, Math.min(30, Math.round(rawScore)));

  if (missingCount === totalCount) {
    issues.push({
      code: 'alt_missing_all',
      category: 'images',
      severity: 'fail',
      label: 'All images missing alt text',
      message: `All ${totalCount} product ${totalCount === 1 ? 'image is' : 'images are'} missing alt text.`,
      fixHint: 'Add descriptive alt text to every product image including product name, color, and angle.',
    });
  } else if (missingCount > 0) {
    issues.push({
      code: 'alt_missing_some',
      category: 'images',
      severity: 'warning',
      label: 'Some images missing alt text',
      message: `${missingCount} of ${totalCount} product ${missingCount === 1 ? 'image is' : 'images are'} missing alt text.`,
      fixHint: `Write concise alt text for the ${missingCount} missing ${missingCount === 1 ? 'image' : 'images'}.`,
    });
  }

  if (lowQualityCount > 0) {
    issues.push({
      code: 'alt_low_quality',
      category: 'images',
      severity: 'warning',
      label: 'Low-quality alt text',
      message: `${lowQualityCount} ${lowQualityCount === 1 ? 'image has' : 'images have'} generic or filename-like alt text.`,
      fixHint: 'Replace filenames (e.g. IMG_4823) or one-word labels with natural product descriptions.',
    });
  }

  const status = issues.some((i) => i.severity === 'fail')
    ? 'fail'
    : issues.length > 0
    ? 'warning'
    : 'pass';

  const reason =
    status === 'pass'
      ? `All ${totalCount} images have descriptive alt text (100% coverage).`
      : missingCount === totalCount
      ? `0 of ${totalCount} images have alt text.`
      : `${presentCount} of ${totalCount} images have alt text (${coveragePercent}% coverage)${
          missingCount > 0 ? `; ${missingCount} missing` : ''
        }${lowQualityCount > 0 ? `; ${lowQualityCount} weak` : ''}.`;

  return {
    status,
    score,
    maxScore: 30,
    totalCount,
    presentCount,
    missingCount,
    lowQualityCount,
    coveragePercent,
    reason,
    fixHint: issues[0]?.fixHint || null,
    items,
    missingAltImages,
    issues,
  };
}

export function evaluateProduct(product) {
  const titleCheck = evaluateTitle(product.title);
  const descriptionCheck = evaluateDescription(product.descriptionHtml || product.descriptionText || '');
  const imagesCheck = evaluateImages(product.images || product.checks?.images?.items || []);

  const score = Math.max(0, Math.min(100, titleCheck.score + descriptionCheck.score + imagesCheck.score));
  const issues = [...titleCheck.issues, ...descriptionCheck.issues, ...imagesCheck.issues];
  const checkStatuses = [titleCheck.status, descriptionCheck.status, imagesCheck.status];

  let status = 'warning';
  if (score < 50 || checkStatuses.includes('fail')) {
    status = 'fail';
  } else if (score >= 80 && checkStatuses.every((s) => s === 'pass')) {
    status = 'pass';
  }

  const recommendations = issues.map((i) => i.fixHint).filter(Boolean);

  return {
    id: product.id,
    shopifyId: product.shopifyId || product.id,
    title: product.title,
    handle: product.handle,
    sku: product.sku || '',
    vendor: product.vendor || '',
    productType: product.productType || '',
    productStatus: (product.productStatus || product.status || 'ACTIVE').toUpperCase(),
    price: product.price || '',
    artVariant: product.artVariant || inferArtVariant(product),
    featuredImageUrl: product.featuredImageUrl || null,
    descriptionHtml: product.descriptionHtml || '',
    descriptionText: product.descriptionText || stripHtml(product.descriptionHtml || ''),
    score,
    status,
    issueCount: issues.length,
    issues,
    checks: {
      title: titleCheck,
      description: descriptionCheck,
      images: imagesCheck,
    },
    recommendations,
    updatedAt: product.updatedAt || new Date().toISOString(),
  };
}

export function inferArtVariant(product = {}) {
  const text = `${product.title || ''} ${product.productType || ''} ${product.handle || ''}`.toLowerCase();
  if (/mug|cup|espresso|ceramic/.test(text)) return 'mug';
  if (/shirt|tee|apparel|linen|jacket|hoodie/.test(text)) return 'shirt';
  if (/tote|handbag|purse/.test(text)) return 'tote';
  if (/candle|wax|scent/.test(text)) return 'candle';
  if (/keyboard|keycap|switch/.test(text)) return 'keyboard';
  if (/serum|oil|cream|skin/.test(text)) return 'serum';
  if (/bottle|flask|tumbler/.test(text)) return 'bottle';
  if (/backpack|daypack|pack/.test(text)) return 'backpack';
  if (/blanket|throw|wool/.test(text)) return 'throw';
  if (/headphone|earbud|audio/.test(text)) return 'headphones';
  if (/planter|pot|plant/.test(text)) return 'planter';
  if (/watch|clock|brass/.test(text)) return 'watch';
  return 'mug';
}

export function computeSummary(products = []) {
  const totalProducts = products.length;
  if (totalProducts === 0) {
    return {
      totalProducts: 0,
      averageScore: 0,
      statusCounts: { pass: 0, warning: 0, fail: 0 },
      checkStatusCounts: {
        title: { pass: 0, warning: 0, fail: 0 },
        description: { pass: 0, warning: 0, fail: 0 },
        images: { pass: 0, warning: 0, fail: 0 },
      },
      imageStats: { totalImages: 0, withAlt: 0, missingAlt: 0, coveragePercent: 0 },
      titleIssues: 0,
      descriptionIssues: 0,
      altIssues: 0,
    };
  }

  const totalScore = products.reduce((sum, p) => sum + p.score, 0);
  const totalImages = products.reduce((sum, p) => sum + p.checks.images.totalCount, 0);
  const withAlt = products.reduce((sum, p) => sum + p.checks.images.presentCount, 0);
  const missingAlt = products.reduce((sum, p) => sum + p.checks.images.missingCount, 0);

  const countBy = (fn) => ({
    pass: products.filter((p) => fn(p) === 'pass').length,
    warning: products.filter((p) => fn(p) === 'warning').length,
    fail: products.filter((p) => fn(p) === 'fail').length,
  });

  const titleCounts = countBy((p) => p.checks.title.status);
  const descCounts = countBy((p) => p.checks.description.status);
  const imgCounts = countBy((p) => p.checks.images.status);

  return {
    totalProducts,
    averageScore: Math.round(totalScore / totalProducts),
    statusCounts: countBy((p) => p.status),
    checkStatusCounts: {
      title: titleCounts,
      description: descCounts,
      images: imgCounts,
    },
    imageStats: {
      totalImages,
      withAlt,
      missingAlt,
      coveragePercent: totalImages ? Math.round((withAlt / totalImages) * 100) : 0,
    },
    titleIssues: titleCounts.warning + titleCounts.fail,
    descriptionIssues: descCounts.warning + descCounts.fail,
    altIssues: imgCounts.warning + imgCounts.fail,
  };
}

export function formatRelativeDate(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getTitleSummary(titleCheck) {
  if (titleCheck.length === 0) return 'Empty title';
  if (titleCheck.status === 'pass') return `${titleCheck.length} chars · Optimal`;
  if (titleCheck.issues.some((i) => i.code === 'title_excessive_caps')) return `${titleCheck.length} chars · ALL CAPS`;
  if (titleCheck.issues.some((i) => i.code === 'title_spam')) return `${titleCheck.length} chars · Promo phrasing`;
  if (titleCheck.length < 30) return `${titleCheck.length} chars · Too short`;
  if (titleCheck.length > 60) return `${titleCheck.length} chars · Too long`;
  return `${titleCheck.length} chars · Review`;
}

export function getDescriptionHealthLabel(descCheck) {
  if (descCheck.status === 'pass') return 'Working fine';
  if (descCheck.status === 'fail') return 'Not working';
  return 'Needs polish';
}

export function getDescriptionSummary(descCheck) {
  if (descCheck.length === 0) return '0 words · Empty';
  if (descCheck.status === 'pass') return `${descCheck.wordCount} words · Healthy`;
  if (descCheck.issues.some((i) => i.code === 'description_poor_structure')) return `${descCheck.wordCount} words · Structure`;
  return `${descCheck.wordCount} words · Short`;
}

export function getAltSummary(imagesCheck) {
  if (imagesCheck.totalCount === 0) return 'No images';
  if (imagesCheck.missingCount === 0 && imagesCheck.lowQualityCount === 0) {
    return `${imagesCheck.totalCount}/${imagesCheck.totalCount} tagged`;
  }
  if (imagesCheck.missingCount > 0) {
    return `${imagesCheck.presentCount}/${imagesCheck.totalCount} · ${imagesCheck.missingCount} missing`;
  }
  return `${imagesCheck.presentCount}/${imagesCheck.totalCount} · ${imagesCheck.lowQualityCount} weak`;
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildAuditCsv(products) {
  const headers = [
    'Product ID',
    'Product Title',
    'Handle',
    'Vendor',
    'Overall Status',
    'SEO Score (0-100)',
    'Title Status',
    'Title Score (0-35)',
    'Title Length',
    'Title Reason',
    'Description Status',
    'Description Health',
    'Description Score (0-35)',
    'Description Chars',
    'Description Reason',
    'Image Alt Status',
    'Image Score (0-30)',
    'Images With Alt',
    'Total Images',
    'Missing Alt Count',
  ];

  const rows = products.map((p) => [
    p.id,
    p.title,
    p.handle,
    p.vendor,
    p.status,
    p.score,
    p.checks.title.status,
    p.checks.title.score,
    p.checks.title.length,
    p.checks.title.reason,
    p.checks.description.status,
    getDescriptionHealthLabel(p.checks.description),
    p.checks.description.score,
    p.checks.description.length,
    p.checks.description.reason,
    p.checks.images.status,
    p.checks.images.score,
    p.checks.images.presentCount,
    p.checks.images.totalCount,
    p.checks.images.missingCount,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}
