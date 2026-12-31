const TITLE_OPTIMAL_MIN = 30;
const TITLE_OPTIMAL_MAX = 60;
const DESCRIPTION_MIN_LENGTH = 150;
const WALL_OF_TEXT_THRESHOLD = 400;

const ALLOWED_ACRONYMS = new Set([
  "LED",
  "USB",
  "SPF",
  "HDMI",
  "BPA",
  "RGB",
  "DIY",
  "XL",
  "XXL",
  "XXXL",
  "PDF",
  "UV",
  "HD",
  "UHD",
  "GPS",
  "NFC",
  "AC",
  "DC",
  "IPX",
  "OEM",
  "OLED",
  "ANC",
  "PRO",
  "USA",
  "UK",
  "EU",
]);

const TITLE_STOPWORDS = new Set([
  "with",
  "from",
  "that",
  "this",
  "your",
  "for",
  "and",
  "the",
  "into",
  "over",
  "plus",
  "pack",
  "size",
]);

const SPAM_PUNCTUATION_RE = /(?:!{2,}|\?{2,}|\${2,}|\*{2,})/;
const SPAM_PHRASE_RE =
  /\b(buy now|free shipping|click here|best price|limited time|100%\s*guaranteed|act now|cheap\s+deal|order today|hot deal)\b/i;

const PLACEHOLDER_TEXT_RE =
  /\b(lorem ipsum|dolor sit amet|coming soon|tbd|todo|insert description|placeholder text)\b/i;

const DANGEROUS_TAG_RE = /<\s*(script|style)\b/i;
const INLINE_STYLE_RE = /\bstyle\s*=/gi;
const HTML_STRUCTURE_RE = /<\s*(p|ul|ol|li|h[1-6]|table|blockquote)\b/i;
const BALANCED_TAGS = [
  "p",
  "ul",
  "ol",
  "li",
  "div",
  "strong",
  "b",
  "em",
  "i",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "table",
  "span",
];

const FILENAME_ALT_RE =
  /\.(jpe?g|png|webp|gif|svg|avif|bmp|tiff?)(\?.*)?$/i;
const CAMERA_ALT_RE =
  /^(img|dsc|pxl|screenshot|photo|image|pic|untitled)[_-]?\d+/i;
const GENERIC_ALT_RE =
  /^(image|photo|picture|product|product image|untitled|alt|logo|thumbnail|banner|test|item|\d+)$/i;

const ISSUE_ALIAS_MAP = {
  title: (code) => code.startsWith("title_"),
  description: (code) => code.startsWith("description_"),
  alt: (code) => code.startsWith("alt_") || code === "images_missing",
  images: (code) => code.startsWith("alt_") || code === "images_missing",
};

const VALID_STATUSES = new Set(["pass", "warning", "fail"]);
const VALID_SORTS = new Set([
  "score_asc",
  "score_desc",
  "title_asc",
  "title_desc",
  "updated_desc",
]);

function decodeEntities(input) {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

/**
 * Strips HTML markup (including script/style blocks) into clean plain text.
 * @param {string} html
 * @returns {string}
 */
export function stripHtmlToText(html) {
  if (typeof html !== "string" || html.length === 0) return "";
  const withoutScripts = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const withBreaks = withoutScripts
    .replace(/<\s*br\s*\/?>/gi, " ")
    .replace(/<\/?\s*(p|li|ul|ol|h[1-6]|div|tr|td|th|table|blockquote|section|article)\b[^>]*>/gi, " ");
  const stripped = withBreaks.replace(/<[^>]+>/g, "");
  return decodeEntities(stripped).replace(/\s+/g, " ").trim();
}

function detectUnbalancedTags(html) {
  const broken = [];
  for (const tag of BALANCED_TAGS) {
    const openRe = new RegExp(`<\\s*${tag}(?:\\s[^>]*)?(?<!/)>`, "gi");
    const closeRe = new RegExp(`<\\s*/\\s*${tag}\\s*>`, "gi");
    const openCount = (html.match(openRe) || []).length;
    const closeCount = (html.match(closeRe) || []).length;
    if (openCount !== closeCount) {
      broken.push(`<${tag}>`);
    }
  }
  return broken;
}

function extractFilename(url, position) {
  if (typeof url === "string" && url.trim().length > 0) {
    try {
      const parsed = new URL(url);
      const segment = parsed.pathname.split("/").filter(Boolean).pop();
      if (segment) return decodeURIComponent(segment);
    } catch {
      const clean = url.split("?")[0].split("#")[0];
      const segment = clean.split("/").filter(Boolean).pop();
      if (segment) return segment;
    }
  }
  return `image-${position}`;
}

function hasRepeatedKeywords(title) {
  const tokens = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 4 && !TITLE_STOPWORDS.has(token));
  const counts = new Map();
  for (const token of tokens) {
    const next = (counts.get(token) || 0) + 1;
    counts.set(token, next);
    if (next >= 3) return token;
  }
  return null;
}

function analyzeExcessiveCaps(title) {
  const alphaChars = title.match(/[A-Za-z]/g) || [];
  const upperChars = title.match(/[A-Z]/g) || [];
  const upperRatio = alphaChars.length > 0 ? upperChars.length / alphaChars.length : 0;

  const words = title
    .split(/[\s\-–—|,:/()]+/)
    .map((w) => w.replace(/[^A-Za-z]/g, ""))
    .filter((w) => w.length >= 4);
  const longAllCapsWords = words.filter(
    (w) => w === w.toUpperCase() && !ALLOWED_ACRONYMS.has(w)
  );

  return (
    (alphaChars.length >= 8 && upperRatio > 0.5) ||
    longAllCapsWords.length >= 2
  );
}

/**
 * Evaluates product title SEO compatibility (0..35).
 * @param {string} rawTitle
 */
export function scoreTitle(rawTitle) {
  const maxScore = 35;
  const value = typeof rawTitle === "string" ? rawTitle.trim() : "";
  const length = value.length;
  const issues = [];

  if (length === 0) {
    issues.push({
      code: "title_missing",
      category: "title",
      severity: "fail",
      label: "Missing product title",
      message: "Product title is empty or contains only whitespace.",
      fixHint: "Add a clear, keyword-rich title between 30 and 60 characters.",
    });

    return {
      status: "fail",
      score: 0,
      maxScore,
      value,
      length: 0,
      optimalMin: TITLE_OPTIMAL_MIN,
      optimalMax: TITLE_OPTIMAL_MAX,
      hasExcessiveCaps: false,
      hasSpamSignals: false,
      reason: "Product title is missing.",
      fixHint: "Add a clear, keyword-rich title between 30 and 60 characters.",
      issues,
    };
  }

  let score = maxScore;

  if (length < TITLE_OPTIMAL_MIN) {
    score -= 12;
    issues.push({
      code: "title_too_short",
      category: "title",
      severity: "warning",
      label: "Title too short",
      message: `Title is ${length} characters, below the optimal ${TITLE_OPTIMAL_MIN}–${TITLE_OPTIMAL_MAX} character range.`,
      fixHint: "Include key attributes like material, color, size, or primary use case to reach 30–60 characters.",
    });
  } else if (length > TITLE_OPTIMAL_MAX) {
    score -= 10;
    issues.push({
      code: "title_too_long",
      category: "title",
      severity: "warning",
      label: "Title too long",
      message: `Title is ${length} characters, above the optimal ${TITLE_OPTIMAL_MIN}–${TITLE_OPTIMAL_MAX} character range and may truncate in search results.`,
      fixHint: "Trim redundant words so the main product name and key qualifier fit within 60 characters.",
    });
  }

  const hasExcessiveCaps = analyzeExcessiveCaps(value);
  if (hasExcessiveCaps) {
    score -= 8;
    issues.push({
      code: "title_excessive_caps",
      category: "title",
      severity: "warning",
      label: "Excessive capitalization",
      message: "Title uses excessive ALL-CAPS text, which reduces readability and can look spammy.",
      fixHint: "Use Title Case or Sentence case, reserving uppercase for brand acronyms only.",
    });
  }

  const repeatedWord = hasRepeatedKeywords(value);
  const hasSpamPunctuation = SPAM_PUNCTUATION_RE.test(value);
  const hasSpamPhrase = SPAM_PHRASE_RE.test(value);
  const hasSpamSignals = Boolean(repeatedWord || hasSpamPunctuation || hasSpamPhrase);

  if (hasSpamSignals) {
    score -= 10;
    const reasons = [];
    if (hasSpamPunctuation) reasons.push("excessive punctuation");
    if (hasSpamPhrase) reasons.push("promotional spam wording");
    if (repeatedWord) reasons.push(`repeated keyword "${repeatedWord}"`);
    issues.push({
      code: "title_spam",
      category: "title",
      severity: "warning",
      label: "Spammy title signals",
      message: `Title contains spam-like signals: ${reasons.join(", ")}.`,
      fixHint: "Remove repeated keywords, promotional hype, and excessive punctuation.",
    });
  }

  score = Math.max(0, Math.min(maxScore, score));
  const status = issues.length === 0 ? "pass" : "warning";
  const reason =
    issues.length === 0
      ? `Title length (${length} chars) is within the optimal ${TITLE_OPTIMAL_MIN}–${TITLE_OPTIMAL_MAX} character range with clean casing and no spam signals.`
      : issues.map((item) => item.message).join(" ");
  const fixHint =
    issues.length === 0 ? null : issues.map((item) => item.fixHint).join(" ");

  return {
    status,
    score,
    maxScore,
    value,
    length,
    optimalMin: TITLE_OPTIMAL_MIN,
    optimalMax: TITLE_OPTIMAL_MAX,
    hasExcessiveCaps,
    hasSpamSignals,
    reason,
    fixHint,
    issues,
  };
}

/**
 * Evaluates product description health and HTML structure (0..35).
 * @param {string} rawHtml
 */
export function scoreDescription(rawHtml) {
  const maxScore = 35;
  const html = typeof rawHtml === "string" ? rawHtml : "";
  const plainText = stripHtmlToText(html);
  const length = plainText.length;
  const wordCount = length === 0 ? 0 : plainText.split(/\s+/).filter(Boolean).length;
  const issues = [];
  const structureNotes = [];

  if (length === 0) {
    issues.push({
      code: "description_missing",
      category: "description",
      severity: "fail",
      label: "Missing product description",
      message: "Product description is empty or contains no readable text.",
      fixHint: "Write at least 150 characters explaining features, materials, sizing, and benefits.",
    });

    return {
      status: "fail",
      score: 0,
      maxScore,
      length: 0,
      wordCount: 0,
      minLength: DESCRIPTION_MIN_LENGTH,
      hasHtmlStructure: false,
      hasCleanMarkup: false,
      hasPlaceholderText: false,
      structureNotes: ["No description content found."],
      reason: "Product description is missing.",
      fixHint: "Write at least 150 characters explaining features, materials, sizing, and benefits.",
      issues,
      plainText,
    };
  }

  let score = maxScore;

  if (length < DESCRIPTION_MIN_LENGTH) {
    score -= 14;
    issues.push({
      code: "description_too_short",
      category: "description",
      severity: "warning",
      label: "Description too short",
      message: `Description is ${length} characters, below the recommended minimum of ${DESCRIPTION_MIN_LENGTH} characters.`,
      fixHint: `Expand the description by at least ${DESCRIPTION_MIN_LENGTH - length} characters with helpful product details and specs.`,
    });
  }

  const hasDangerousTags = DANGEROUS_TAG_RE.test(html);
  const inlineStyleCount = (html.match(INLINE_STYLE_RE) || []).length;
  const hasExcessiveInlineStyles = inlineStyleCount >= 4;
  const brokenTags = detectUnbalancedTags(html);
  const hasPlaceholderText = PLACEHOLDER_TEXT_RE.test(plainText);
  const hasSemanticTags = HTML_STRUCTURE_RE.test(html);
  const hasParagraphBreaks = /\n\s*\n/.test(html);
  const isWallOfText =
    length >= WALL_OF_TEXT_THRESHOLD && !hasSemanticTags && !hasParagraphBreaks;

  let hasCleanMarkup = true;
  const structureIssues = [];

  if (hasDangerousTags) {
    hasCleanMarkup = false;
    structureIssues.push("Contains disallowed <script> or <style> tags.");
    structureNotes.push("Remove embedded <script> and <style> tags from product copy.");
  }
  if (hasExcessiveInlineStyles) {
    hasCleanMarkup = false;
    structureIssues.push(`Contains ${inlineStyleCount} inline style attributes.`);
    structureNotes.push("Move inline styles into your Shopify theme stylesheet.");
  }
  if (brokenTags.length > 0) {
    hasCleanMarkup = false;
    structureIssues.push(`Unbalanced HTML tags detected: ${brokenTags.join(", ")}.`);
    structureNotes.push(`Fix mismatched opening/closing tags: ${brokenTags.join(", ")}.`);
  }
  if (hasPlaceholderText) {
    structureIssues.push("Contains placeholder text (e.g. lorem ipsum or TBD).");
    structureNotes.push("Replace placeholder copy with final product details.");
  }
  if (isWallOfText) {
    structureIssues.push(
      `Long unformatted block of text (${length} chars) without paragraph, heading, or list markup.`
    );
    structureNotes.push("Break long copy into short <p> paragraphs and <ul> bullet points.");
  }

  const hasHtmlStructure = hasSemanticTags || (!isWallOfText && hasCleanMarkup);

  if (structureIssues.length > 0) {
    score -= hasDangerousTags ? 10 : 8;
    issues.push({
      code: "description_poor_structure",
      category: "description",
      severity: "warning",
      label: "Poor description structure",
      message: structureIssues.join(" "),
      fixHint: structureNotes.join(" "),
    });
  } else if (hasSemanticTags) {
    structureNotes.push("Structured with semantic HTML elements.");
  } else {
    structureNotes.push("Clean plain-text copy with readable length.");
  }

  score = Math.max(0, Math.min(maxScore, score));
  const status = issues.length === 0 ? "pass" : "warning";
  const reason =
    issues.length === 0
      ? `Description has ${length} characters of clean, well-structured content (minimum ${DESCRIPTION_MIN_LENGTH}).`
      : issues.map((item) => item.message).join(" ");
  const fixHint =
    issues.length === 0 ? null : issues.map((item) => item.fixHint).join(" ");

  return {
    status,
    score,
    maxScore,
    length,
    wordCount,
    minLength: DESCRIPTION_MIN_LENGTH,
    hasHtmlStructure,
    hasCleanMarkup,
    hasPlaceholderText,
    structureNotes,
    reason,
    fixHint,
    issues,
    plainText,
  };
}

function isLowQualityAltText(altText) {
  const trimmed = altText.trim();
  if (trimmed.length < 3) return true;
  if (FILENAME_ALT_RE.test(trimmed)) return true;
  if (CAMERA_ALT_RE.test(trimmed)) return true;
  if (GENERIC_ALT_RE.test(trimmed)) return true;
  return false;
}

/**
 * Evaluates product image alt-tag coverage and quality (0..30).
 * @param {Array<{id?: string, url?: string, altText?: string|null, position?: number}>} rawImages
 * @param {string} [productTitle]
 */
export function scoreImages(rawImages, productTitle = "") {
  const maxScore = 30;
  const list = Array.isArray(rawImages) ? rawImages : [];
  const labelHint = productTitle ? `"${productTitle}"` : "the product";
  const issues = [];

  if (list.length === 0) {
    issues.push({
      code: "images_missing",
      category: "images",
      severity: "warning",
      label: "No product images",
      message: "Product has no images uploaded, so alt-tag coverage cannot be verified.",
      fixHint: `Upload at least one clear image of ${labelHint} with descriptive alt text.`,
    });

    return {
      status: "warning",
      score: 0,
      maxScore,
      totalCount: 0,
      presentCount: 0,
      missingCount: 0,
      lowQualityCount: 0,
      coveragePercent: 0,
      reason: "Product has no images uploaded.",
      fixHint: `Upload at least one clear image of ${labelHint} with descriptive alt text.`,
      items: [],
      missingAltImages: [],
      issues,
    };
  }

  let presentCount = 0;
  let lowQualityCount = 0;

  const items = list.map((img, idx) => {
    const position = Number.isInteger(img?.position) && img.position > 0 ? img.position : idx + 1;
    const url = typeof img?.url === "string" ? img.url : "";
    const filename = extractFilename(url, position);
    const id = typeof img?.id === "string" && img.id.trim() ? img.id.trim() : `img_${position}`;
    const altText = typeof img?.altText === "string" ? img.altText.trim() : "";
    const hasAlt = altText.length > 0;
    const mediaMeta =
      typeof img?.mediaId === "string" && img.mediaId.trim()
        ? { mediaId: img.mediaId.trim() }
        : {};

    if (!hasAlt) {
      return {
        id,
        ...mediaMeta,
        url,
        filename,
        position,
        altText: "",
        hasAlt: false,
        status: "fail",
        reason: "Alt text is missing.",
        fixHint: `Describe what '${filename}' shows, e.g. product name, color, and angle.`,
      };
    }

    presentCount += 1;
    if (isLowQualityAltText(altText)) {
      lowQualityCount += 1;
      return {
        id,
        ...mediaMeta,
        url,
        filename,
        position,
        altText,
        hasAlt: true,
        status: "warning",
        reason: `Alt text "${altText}" looks like a filename or generic placeholder.`,
        fixHint: `Replace "${altText}" on '${filename}' with a concise description of what the image shows.`,
      };
    }

    return {
      id,
      ...mediaMeta,
      url,
      filename,
      position,
      altText,
      hasAlt: true,
      status: "pass",
      reason: "Descriptive alt text present.",
      fixHint: null,
    };
  });

  const totalCount = items.length;
  const missingAltImages = items.filter((item) => !item.hasAlt);
  const missingCount = missingAltImages.length;
  const coveragePercent = Math.round((presentCount / totalCount) * 100);

  let score = Math.round((presentCount / totalCount) * maxScore);
  if (lowQualityCount > 0) {
    score -= Math.min(6, lowQualityCount * 2);
  }
  score = Math.max(0, Math.min(maxScore, score));

  if (missingCount === totalCount) {
    issues.push({
      code: "alt_missing_all",
      category: "images",
      severity: "fail",
      label: "All images missing alt text",
      message: `All ${totalCount} product ${totalCount === 1 ? "image is" : "images are"} missing alt text.`,
      fixHint: "Add descriptive alt text to every product image including product name, color, and angle.",
    });
  } else if (missingCount > 0) {
    issues.push({
      code: "alt_missing_some",
      category: "images",
      severity: "warning",
      label: "Some images missing alt text",
      message: `${missingCount} of ${totalCount} product ${totalCount === 1 ? "image is" : "images are"} missing alt text.`,
      fixHint: "Add descriptive alt text including the product name and visible angle or detail to each missing image.",
    });
  }

  if (lowQualityCount > 0) {
    issues.push({
      code: "alt_low_quality",
      category: "images",
      severity: "warning",
      label: "Low-quality alt text detected",
      message: `${lowQualityCount} product ${lowQualityCount === 1 ? "image uses" : "images use"} filename-like or generic alt text.`,
      fixHint: "Replace generic or filename alt text with natural, descriptive phrases.",
    });
  }

  let status = "pass";
  if (missingCount === totalCount) {
    status = "fail";
  } else if (missingCount > 0 || lowQualityCount > 0) {
    status = "warning";
  }

  let reason;
  if (status === "pass") {
    reason = `All ${totalCount} ${totalCount === 1 ? "image has" : "images have"} descriptive alt text (100% coverage).`;
  } else if (missingCount === totalCount) {
    reason = `0 of ${totalCount} images have alt text (0% coverage).`;
  } else if (missingCount > 0 && lowQualityCount > 0) {
    reason = `${presentCount} of ${totalCount} images have alt text (${coveragePercent}% coverage); ${missingCount} missing and ${lowQualityCount} low-quality.`;
  } else if (missingCount > 0) {
    reason = `${presentCount} of ${totalCount} images have alt text (${coveragePercent}% coverage); ${missingCount} ${missingCount === 1 ? "image is" : "images are"} missing alt text.`;
  } else {
    reason = `All ${totalCount} images have alt text, but ${lowQualityCount} ${lowQualityCount === 1 ? "looks" : "look"} generic or filename-based.`;
  }

  const fixHints = [];
  if (missingCount > 0) {
    fixHints.push(
      `Write concise, descriptive alt text for the ${missingCount} missing ${missingCount === 1 ? "image" : "images"}.`
    );
  }
  if (lowQualityCount > 0) {
    fixHints.push(
      `Improve ${lowQualityCount} generic or filename-like alt ${lowQualityCount === 1 ? "tag" : "tags"}.`
    );
  }

  return {
    status,
    score,
    maxScore,
    totalCount,
    presentCount,
    missingCount,
    lowQualityCount,
    coveragePercent,
    reason,
    fixHint: fixHints.length > 0 ? fixHints.join(" ") : null,
    items,
    missingAltImages,
    issues,
  };
}

function buildRecommendations(checks, title) {
  const recs = [];
  const allIssues = [
    ...checks.title.issues,
    ...checks.description.issues,
    ...checks.images.issues,
  ];

  // Prioritize fails before warnings
  const ordered = [
    ...allIssues.filter((i) => i.severity === "fail"),
    ...allIssues.filter((i) => i.severity === "warning"),
  ];

  for (const issue of ordered) {
    if (issue.code === "alt_missing_some" || issue.code === "alt_missing_all") {
      const names = checks.images.missingAltImages
        .slice(0, 3)
        .map((img) => img.filename)
        .join(", ");
      const more =
        checks.images.missingAltImages.length > 3
          ? ` and ${checks.images.missingAltImages.length - 3} more`
          : "";
      recs.push(
        `Add descriptive alt text to ${checks.images.missingCount} missing product ${checks.images.missingCount === 1 ? "image" : "images"}${names ? ` (${names}${more})` : ""}.`
      );
    } else if (issue.code === "title_missing") {
      recs.push("Add a descriptive product title between 30 and 60 characters.");
    } else if (issue.code === "title_too_short") {
      recs.push(
        `Expand the title${title ? ` "${title}"` : ""} to 30–60 characters with key product attributes.`
      );
    } else if (issue.code === "title_too_long") {
      recs.push("Shorten the product title to 60 characters or fewer to avoid SERP truncation.");
    } else if (issue.code === "title_excessive_caps") {
      recs.push("Switch the product title to Title Case instead of excessive uppercase letters.");
    } else if (issue.code === "title_spam") {
      recs.push("Clean up promotional hype, repeated keywords, or excess punctuation in the title.");
    } else if (issue.code === "description_missing") {
      recs.push("Write a product description of at least 150 characters covering features and specs.");
    } else if (issue.code === "description_too_short") {
      recs.push(
        `Expand the description to at least 150 characters (currently ${checks.description.length}).`
      );
    } else if (issue.code === "description_poor_structure") {
      recs.push(issue.fixHint);
    } else if (issue.code === "images_missing") {
      recs.push("Upload at least one product image with descriptive alt text.");
    } else if (issue.code === "alt_low_quality") {
      recs.push("Replace generic or filename-like image alt text with clear descriptions.");
    }
  }

  return Array.from(new Set(recs));
}

/**
 * Evaluates a normalized Shopify product into a ProductSeoReport.
 * @param {object} product
 * @param {{includeDescription?: boolean}} [options]
 */
export function evaluateProductSeo(product, { includeDescription = false } = {}) {
  const rawTitle = typeof product?.title === "string" ? product.title : "";
  const descriptionHtml =
    typeof product?.descriptionHtml === "string" ? product.descriptionHtml : "";
  const rawImages = Array.isArray(product?.images) ? product.images : [];

  const titleCheck = scoreTitle(rawTitle);
  const { plainText: descriptionText, ...descriptionCheck } =
    scoreDescription(descriptionHtml);
  const imagesCheck = scoreImages(rawImages, titleCheck.value);

  const score = Math.max(
    0,
    Math.min(100, titleCheck.score + descriptionCheck.score + imagesCheck.score)
  );

  let status = "warning";
  if (
    score < 50 ||
    titleCheck.status === "fail" ||
    descriptionCheck.status === "fail" ||
    imagesCheck.status === "fail"
  ) {
    status = "fail";
  } else if (
    score >= 80 &&
    titleCheck.status === "pass" &&
    descriptionCheck.status === "pass" &&
    imagesCheck.status === "pass"
  ) {
    status = "pass";
  }

  const issues = [
    ...titleCheck.issues,
    ...descriptionCheck.issues,
    ...imagesCheck.issues,
  ];

  const featuredImageUrl =
    imagesCheck.items.length > 0 && imagesCheck.items[0].url
      ? imagesCheck.items[0].url
      : null;

  const report = {
    id: String(product?.id || ""),
    shopifyId: String(product?.shopifyId || product?.id || ""),
    title: titleCheck.value,
    handle: String(product?.handle || ""),
    vendor: String(product?.vendor || ""),
    productType: String(product?.productType || ""),
    productStatus: String(product?.productStatus || "ACTIVE").toUpperCase(),
    featuredImageUrl,
    score,
    status,
    issueCount: issues.length,
    issues,
    checks: {
      title: titleCheck,
      description: descriptionCheck,
      images: imagesCheck,
    },
    recommendations: buildRecommendations(
      { title: titleCheck, description: descriptionCheck, images: imagesCheck },
      titleCheck.value
    ),
    updatedAt: product?.updatedAt || new Date().toISOString(),
  };

  if (includeDescription) {
    return {
      ...report,
      descriptionHtml,
      descriptionText,
    };
  }

  return report;
}

/**
 * Aggregates KPI summary metrics across all product SEO reports.
 * @param {Array<object>} reports
 * @param {{source: "mock"|"shopify", generatedAt: string}} meta
 */
export function buildSeoSummary(reports, { source, generatedAt }) {
  const totalProducts = reports.length;
  const statusCounts = { pass: 0, warning: 0, fail: 0 };
  const checkStatusCounts = {
    title: { pass: 0, warning: 0, fail: 0 },
    description: { pass: 0, warning: 0, fail: 0 },
    images: { pass: 0, warning: 0, fail: 0 },
  };
  let scoreSum = 0;
  let totalImages = 0;
  let withAlt = 0;
  let missingAlt = 0;

  const issueCounts = {};
  const issueMeta = new Map();

  for (const report of reports) {
    scoreSum += report.score;
    statusCounts[report.status] += 1;
    checkStatusCounts.title[report.checks.title.status] += 1;
    checkStatusCounts.description[report.checks.description.status] += 1;
    checkStatusCounts.images[report.checks.images.status] += 1;

    totalImages += report.checks.images.totalCount;
    withAlt += report.checks.images.presentCount;
    missingAlt += report.checks.images.missingCount;

    const seenCodes = new Set();
    for (const issue of report.issues) {
      if (seenCodes.has(issue.code)) continue;
      seenCodes.add(issue.code);
      issueCounts[issue.code] = (issueCounts[issue.code] || 0) + 1;
      if (!issueMeta.has(issue.code)) {
        issueMeta.set(issue.code, {
          code: issue.code,
          category: issue.category,
          label: issue.label,
          severity: issue.severity,
        });
      }
    }
  }

  const topIssues = Object.entries(issueCounts)
    .map(([code, count]) => ({
      ...issueMeta.get(code),
      count,
    }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

  return {
    source,
    generatedAt,
    totalProducts,
    averageScore: totalProducts === 0 ? 0 : Math.round(scoreSum / totalProducts),
    statusCounts,
    checkStatusCounts,
    imageStats: {
      totalImages,
      withAlt,
      missingAlt,
      coveragePercent: totalImages === 0 ? 0 : Math.round((withAlt / totalImages) * 100),
    },
    issueCounts,
    topIssues,
  };
}

/**
 * Validates and normalizes list query parameters.
 * @param {object} query
 */
export function parseListQuery(query = {}) {
  const search = typeof query.search === "string" ? query.search.trim() : "";

  let status = [];
  if (typeof query.status === "string" && query.status.trim().length > 0) {
    const parts = query.status
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    for (const item of parts) {
      if (!VALID_STATUSES.has(item)) {
        return {
          error: `Invalid status filter '${item}'. Allowed values: pass, warning, fail.`,
        };
      }
    }
    status = Array.from(new Set(parts));
  }

  const issue =
    typeof query.issue === "string" && query.issue.trim().length > 0
      ? query.issue.trim().toLowerCase()
      : null;

  const sort =
    typeof query.sort === "string" && query.sort.trim().length > 0
      ? query.sort.trim().toLowerCase()
      : "score_asc";
  if (!VALID_SORTS.has(sort)) {
    return {
      error: `Invalid sort value '${sort}'. Allowed values: ${Array.from(VALID_SORTS).join(", ")}.`,
    };
  }

  const rawPage = query.page === undefined || query.page === "" ? "1" : String(query.page);
  if (!/^\d+$/.test(rawPage) || Number.parseInt(rawPage, 10) < 1) {
    return { error: "Invalid page parameter. Must be an integer >= 1." };
  }
  const page = Number.parseInt(rawPage, 10);

  const rawLimit = query.limit === undefined || query.limit === "" ? "25" : String(query.limit);
  const parsedLimit = Number.parseInt(rawLimit, 10);
  if (!/^\d+$/.test(rawLimit) || parsedLimit < 1 || parsedLimit > 100) {
    return { error: "Invalid limit parameter. Must be an integer between 1 and 100." };
  }

  return {
    filters: { search, status, issue, sort },
    page,
    limit: parsedLimit,
  };
}

/**
 * Filters, sorts, and paginates product SEO reports.
 * @param {Array<object>} reports
 * @param {{filters: object, page: number, limit: number}} params
 */
export function filterSortPaginateReports(reports, { filters, page, limit }) {
  const searchLower = filters.search.toLowerCase();
  const statusSet = new Set(filters.status);
  const aliasMatcher = filters.issue ? ISSUE_ALIAS_MAP[filters.issue] : null;

  const filtered = reports.filter((report) => {
    if (statusSet.size > 0 && !statusSet.has(report.status)) {
      return false;
    }

    if (filters.issue) {
      const hasIssue = report.issues.some((item) =>
        aliasMatcher ? aliasMatcher(item.code) : item.code === filters.issue
      );
      if (!hasIssue) return false;
    }

    if (searchLower) {
      const haystack = [
        report.title,
        report.handle,
        report.vendor,
        report.productType,
        report.id,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(searchLower)) return false;
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (filters.sort) {
      case "score_desc":
        return b.score - a.score || a.title.localeCompare(b.title);
      case "title_asc":
        return a.title.localeCompare(b.title);
      case "title_desc":
        return b.title.localeCompare(a.title);
      case "updated_desc":
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      case "score_asc":
      default:
        return a.score - b.score || a.title.localeCompare(b.title);
    }
  });

  const total = sorted.length;
  const totalPages = total === 0 ? 1 : Math.ceil(total / limit);
  const startIndex = (page - 1) * limit;
  const items = sorted.slice(startIndex, startIndex + limit);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages && total > 0,
      hasPrevPage: page > 1,
    },
  };
}
