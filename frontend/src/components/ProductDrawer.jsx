import React, { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Banner,
  BlockStack,
  Button,
  ButtonGroup,
  Card,
  Icon,
  InlineGrid,
  InlineStack,
  ProgressBar,
  Tabs,
  Text,
  TextField,
  Thumbnail,
} from '@shopify/polaris';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardIcon,
  ExternalIcon,
  ImageIcon,
  MagicIcon,
  ResetIcon,
  TextAlignLeftIcon,
  TextTitleIcon,
  XIcon,
} from '@shopify/polaris-icons';
import { SmartImage } from './SmartImage.jsx';
import {
  evaluateDescription,
  evaluateImages,
  evaluateTitle,
  getDescriptionHealthLabel,
  statusDisplayLabel,
  stripHtml,
} from '../utils/seoRules.js';
import {
  generateDescriptionSuggestion,
  generateTitleSuggestion,
} from '../utils/suggestions.js';
import { saveProductSeo } from '../services/seoApi.js';
import { buildShopifyAdminProductUrl } from '../utils/shopifyContext.js';

const TONE = {
  pass: 'success',
  warning: 'attention',
  fail: 'critical',
};

const BAR_TONE = {
  pass: 'success',
  warning: 'highlight',
  fail: 'critical',
};

function sanitizeDisplayHtml(html = '') {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\son\w+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/style\s*=\s*["'][^"']*["']/gi, '');
}

export function ProductDrawer({
  product,
  storeDomain,
  sourceMode,
  canWriteProducts,
  canWriteFiles = true,
  grantedScopes = [],
  isLiveShopify,
  isEmbedded,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  onProductSaved,
  onNotify,
}) {
  const [draftTitle, setDraftTitle] = useState(product.title);
  const [draftDesc, setDraftDesc] = useState(product.descriptionHtml || '');
  const [draftAlts, setDraftAlts] = useState({});
  const [descView, setDescView] = useState('edit');
  const [descFromTemplate, setDescFromTemplate] = useState(false);
  const [serpDevice, setSerpDevice] = useState('desktop');
  const [activeTab, setActiveTab] = useState(0);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  useEffect(() => {
    setDraftTitle(product.title);
    setDraftDesc(product.descriptionHtml || '');
    const map = {};
    for (const img of product.checks.images.items) {
      map[img.id] = img.altText || '';
    }
    setDraftAlts(map);
    setDescView('edit');
    setDescFromTemplate(false);
    setConfirmOpen(false);
    setSaving(false);
    setSaveError(null);
    setActiveTab(0);
  }, [product.id]);

  // Keep draft fields synced if the saved product updates externally
  const imagesAltSyncKey = useMemo(
    () =>
      product.checks.images.items
        .map((img) => `${img.id}:${img.altText || ''}`)
        .join('|'),
    [product.checks.images.items]
  );

  useEffect(() => {
    setDraftTitle(product.title);
    setDraftDesc(product.descriptionHtml || '');
    setDescFromTemplate(false);
  }, [product.title, product.descriptionHtml]);

  useEffect(() => {
    const map = {};
    for (const img of product.checks.images.items) {
      map[img.id] = img.altText || '';
    }
    setDraftAlts(map);
  }, [product.id, imagesAltSyncKey]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (confirmOpen) setConfirmOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, onClose]);

  const titleChanged = draftTitle !== product.title;
  const descChanged = draftDesc !== (product.descriptionHtml || '');
  const changedImages = useMemo(
    () =>
      product.checks.images.items.filter(
        (img) => (draftAlts[img.id] ?? img.altText ?? '').trim() !== (img.altText || '').trim()
      ),
    [draftAlts, product.checks.images.items]
  );
  const altChanged = changedImages.length > 0;
  const hasWritableChanges = titleChanged || descChanged || altChanged;
  const hasDraftChanges = hasWritableChanges;

  const liveTitleCheck = useMemo(
    () => (titleChanged ? evaluateTitle(draftTitle) : product.checks.title),
    [draftTitle, product.checks.title, titleChanged]
  );

  const liveDescCheck = useMemo(
    () => (descChanged ? evaluateDescription(draftDesc) : product.checks.description),
    [descChanged, draftDesc, product.checks.description]
  );

  const liveImagesCheck = useMemo(() => {
    if (!altChanged) return product.checks.images;
    const updated = product.checks.images.items.map((img) => ({
      ...img,
      altText: draftAlts[img.id] ?? img.altText,
    }));
    const evaluated = evaluateImages(updated);
    evaluated.items = evaluated.items.map((img, i) => ({
      ...img,
      suggestedAlt: product.checks.images.items[i]?.suggestedAlt || img.suggestedAlt,
    }));
    return evaluated;
  }, [altChanged, draftAlts, product.checks.images]);

  const suggestedTitle = useMemo(() => generateTitleSuggestion(product), [product]);
  const suggestedDesc = useMemo(() => generateDescriptionSuggestion(product), [product]);

  const liveTotalScore = Math.max(
    0,
    Math.min(100, liveTitleCheck.score + liveDescCheck.score + liveImagesCheck.score)
  );
  const statuses = [liveTitleCheck.status, liveDescCheck.status, liveImagesCheck.status];
  const liveStatus =
    liveTotalScore < 50 || statuses.includes('fail')
      ? 'fail'
      : liveTotalScore >= 80 && statuses.every((s) => s === 'pass')
      ? 'pass'
      : 'warning';

  const scoreDiff = liveTotalScore - product.score;
  const plainDesc = stripHtml(draftDesc);
  const firstImg = liveImagesCheck.items[0];
  const adminUrl = isLiveShopify
    ? buildShopifyAdminProductUrl(storeDomain, product.shopifyId || product.id)
    : null;

  const drawerTabs = [
    { id: 'all', content: 'All checks' },
    { id: 'title', content: `Title (${liveTitleCheck.score}/35)` },
    { id: 'description', content: `Description (${liveDescCheck.score}/35)` },
    {
      id: 'images',
      content:
        liveImagesCheck.missingCount > 0
          ? `Images (${liveImagesCheck.missingCount} missing)`
          : `Images (${liveImagesCheck.score}/30)`,
    },
  ];

  const showTitle = activeTab === 0 || activeTab === 1;
  const showDesc = activeTab === 0 || activeTab === 2;
  const showImages = activeTab === 0 || activeTab === 3;

  const handleUseTitleSuggestion = () => {
    setDraftTitle(suggestedTitle);
    setSaveError(null);
    onNotify('Suggested title added to editor — review before saving');
  };

  const handleUseDescSuggestion = () => {
    setDraftDesc(suggestedDesc);
    setDescFromTemplate(true);
    setDescView('edit');
    setSaveError(null);
    onNotify('Description draft template loaded — review and edit before saving');
  };

  const resetDrafts = () => {
    setDraftTitle(product.title);
    setDraftDesc(product.descriptionHtml || '');
    const map = {};
    for (const img of product.checks.images.items) {
      map[img.id] = img.altText || '';
    }
    setDraftAlts(map);
    setDescFromTemplate(false);
    setConfirmOpen(false);
    setSaveError(null);
    onNotify('Drafts reset to current catalog values');
  };

  const applyAllSuggestedAlts = () => {
    const next = { ...draftAlts };
    for (const img of liveImagesCheck.items) {
      if (img.status !== 'pass' && img.suggestedAlt) {
        next[img.id] = img.suggestedAlt;
      }
    }
    setDraftAlts(next);
    onNotify('Suggested alt tags applied in preview');
  };

  const handleConfirmSave = async () => {
    if (!hasWritableChanges || saving) return;
    setSaving(true);
    setSaveError(null);

    const payload = {};
    if (titleChanged) payload.title = draftTitle.trim();
    if (descChanged) payload.descriptionHtml = draftDesc;
    if (altChanged) {
      payload.images = changedImages.map((img) => ({
        id: img.id,
        altText: (draftAlts[img.id] ?? '').trim(),
      }));
    }

    try {
      const result = await saveProductSeo(product.id, payload, {
        sourceMode,
        currentProduct: product,
      });
      setConfirmOpen(false);
      setDescFromTemplate(false);
      if (result.product) {
        onProductSaved(result.product, result);
      } else {
        // Fallback if backend omitted full product body
        const updated = {
          ...product,
          ...(payload.title !== undefined ? { title: payload.title } : {}),
          ...(payload.descriptionHtml !== undefined
            ? { descriptionHtml: payload.descriptionHtml, descriptionText: stripHtml(payload.descriptionHtml) }
            : {}),
        };
        onProductSaved(updated, result);
      }
    } catch (err) {
      const code = err?.code || '';
      const partialProductUpdated =
        err?.details && typeof err.details === 'object' && err.details.productUpdated === true;
      if (partialProductUpdated && err.details.failedStep === 'images') {
        setSaveError({
          title: 'Title/Description saved — Image alt tags failed',
          message:
            err.message ||
            'Product Title/Description updated in Shopify, but updating image alt tags failed. Check write_files permission and retry.',
        });
      } else if (err?.status === 403 || code === 'MISSING_WRITE_SCOPE') {
        const missingScope = altChanged && !canWriteFiles ? 'write_files' : 'write_products';
        setSaveError({
          title: `Missing ${missingScope} permission`,
          message:
            err.message ||
            `Your Shopify app token does not have ${missingScope} scope yet. Approve ${missingScope} in OptiProduct and refresh your token to save live changes.`,
        });
      } else if (err?.status === 422 || code === 'SHOPIFY_USER_ERROR') {
        const userErrors = Array.isArray(err?.details)
          ? err.details.map((d) => d.message || String(d)).filter(Boolean).join(' ')
          : '';
        setSaveError({
          title: 'Validation error',
          message: userErrors || err.message || 'Shopify rejected the updated title or description.',
        });
      } else {
        setSaveError({
          title: 'Could not save changes',
          message: err?.message || 'Network or backend error while saving. Your draft is still preserved.',
        });
      }
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const copyFixPlan = async () => {
    const lines = [
      `SEO Fix Plan — ${product.title}`,
      `Score: ${product.score} → ${liveTotalScore}/100 (${statusDisplayLabel(liveStatus)})`,
      '',
      `Title (${liveTitleCheck.length} chars): ${draftTitle}`,
      ...(liveTitleCheck.fixHint ? [`Hint: ${liveTitleCheck.fixHint}`] : []),
      '',
      `Description (${liveDescCheck.length} chars / ${liveDescCheck.wordCount} words): ${getDescriptionHealthLabel(liveDescCheck)}`,
      ...(liveDescCheck.fixHint ? [`Hint: ${liveDescCheck.fixHint}`] : []),
      '',
      `Image Alt Tags (${liveImagesCheck.presentCount}/${liveImagesCheck.totalCount}):`,
      ...liveImagesCheck.items.map(
        (img) => `  - ${img.filename}: "${draftAlts[img.id] ?? img.altText}"`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onNotify('SEO fix plan copied to clipboard');
    } catch {
      onNotify('Could not copy automatically — select text manually');
    }
  };

  const changedFieldsList = [
    titleChanged ? 'Title' : null,
    descChanged ? 'Description' : null,
    altChanged
      ? changedImages.length === 1
        ? '1 Image alt tag'
        : `${changedImages.length} Image alt tags`
      : null,
  ].filter(Boolean);
  const changedFieldsSummary =
    changedFieldsList.length <= 1
      ? changedFieldsList.join('')
      : `${changedFieldsList.slice(0, -1).join(', ')} & ${changedFieldsList[changedFieldsList.length - 1]}`;

  const missingProductScope = (titleChanged || descChanged) && !canWriteProducts;
  const missingFilesScope = altChanged && !canWriteFiles;
  const saveDisabled =
    !hasWritableChanges || missingProductScope || missingFilesScope || saving;
  const saveButtonLabel =
    sourceMode === 'demo'
      ? 'Save in demo mode'
      : sourceMode === 'backend-mock'
      ? 'Save changes'
      : 'Save to Shopify';

  return (
    <div
      className="seo-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="seo-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`SEO audit for ${product.title}`}
      >
        {/* Header */}
        <div className="seo-drawer-header">
          <InlineStack gap="300" blockAlign="center" wrap={false}>
            <Thumbnail
              size="medium"
              alt={firstImg?.altText || product.title}
              source={() => (
                <div className="seo-thumb-fill">
                  <SmartImage
                    url={product.featuredImageUrl || firstImg?.url}
                    alt={firstImg?.altText || product.title}
                    artVariant={product.artVariant}
                    angle={0}
                  />
                </div>
              )}
            />
            <BlockStack gap="050">
              <Text as="h2" variant="headingMd">
                {product.title}
              </Text>
              <Text as="p" variant="bodyXs" tone="subdued">
                {product.vendor}
                {product.productType ? ` · ${product.productType}` : ''}
                {product.sku ? ` · ${product.sku}` : ''}
                {product.price ? ` · ${product.price}` : ''}
              </Text>
            </BlockStack>
          </InlineStack>

          <ButtonGroup variant="segmented">
            <Button
              icon={ChevronLeftIcon}
              accessibilityLabel="Previous product"
              disabled={!hasPrev}
              onClick={onPrev}
            />
            <Button
              icon={ChevronRightIcon}
              accessibilityLabel="Next product"
              disabled={!hasNext}
              onClick={onNext}
            />
            <Button
              icon={XIcon}
              accessibilityLabel="Close drawer"
              onClick={onClose}
            />
          </ButtonGroup>
        </div>

        {/* Section Tabs */}
        <div className="seo-drawer-tabs">
          <Tabs tabs={drawerTabs} selected={activeTab} onSelect={setActiveTab} />
        </div>

        {/* Body */}
        <div className="seo-drawer-body">
          {/* Missing write_products permission warning */}
          {!canWriteProducts && (
            <Banner tone="warning" title="write_products permission required to save">
              <Text as="p" variant="bodySm">
                OptiProduct currently has read-only access
                {grantedScopes.length > 0 ? ` (${grantedScopes.join(', ')})` : ''}. Approve{' '}
                <strong>write_products</strong> in your app configuration and refresh the token
                before saving live changes to Shopify. You can still test suggestions, edit drafts,
                preview scores, and copy the fix plan.
              </Text>
            </Banner>
          )}

          {/* Missing write_files permission warning when editing alt tags */}
          {!canWriteFiles && (
            <Banner tone="warning" title="write_files permission required for image alt-tag saves">
              <Text as="p" variant="bodySm">
                Saving image alt tags requires the <strong>write_files</strong> scope in Shopify Admin
                GraphQL 2025-01 (<code>fileUpdate</code>). Approve <strong>write_files</strong> and
                refresh your app token before saving alt-tag edits live.
              </Text>
            </Banner>
          )}

          {/* Save error alert */}
          {saveError && (
            <Banner
              tone="critical"
              title={saveError.title}
              onDismiss={() => setSaveError(null)}
            >
              <Text as="p" variant="bodySm">{saveError.message}</Text>
            </Banner>
          )}

          {/* Live Score Summary (Before → After delta) */}
          <Card>
            <InlineStack align="space-between" blockAlign="center" wrap gap="300">
              <InlineStack gap="300" blockAlign="center">
                <InlineStack gap="150" blockAlign="baseline">
                  {hasDraftChanges && scoreDiff !== 0 ? (
                    <>
                      <Text as="span" variant="headingLg" tone="subdued" numeric>
                        {product.score}
                      </Text>
                      <Text as="span" variant="bodyMd" tone="subdued">
                        →
                      </Text>
                      <Text as="span" variant="headingXl" numeric>
                        {liveTotalScore}
                      </Text>
                    </>
                  ) : (
                    <Text as="span" variant="headingXl" numeric>
                      {liveTotalScore}
                    </Text>
                  )}
                  <Text as="span" variant="bodySm" tone="subdued">
                    / 100
                  </Text>
                </InlineStack>
                <BlockStack gap="050" inlineAlign="start">
                  <Badge tone={TONE[liveStatus]}>
                    {hasDraftChanges
                      ? `Preview: ${statusDisplayLabel(liveStatus)}`
                      : statusDisplayLabel(liveStatus)}
                  </Badge>
                  <Text as="span" variant="bodyXs" tone="subdued" numeric>
                    {hasDraftChanges
                      ? scoreDiff > 0
                        ? `+${scoreDiff} pts improvement`
                        : scoreDiff < 0
                        ? `${scoreDiff} pts change`
                        : 'Unsaved edits (same score)'
                      : `${product.issueCount} ${product.issueCount === 1 ? 'issue' : 'issues'} detected`}
                  </Text>
                </BlockStack>
              </InlineStack>

              <InlineStack gap="150" wrap>
                <Badge>Title {liveTitleCheck.score}/35</Badge>
                <Badge>Desc {liveDescCheck.score}/35</Badge>
                <Badge>Alt {liveImagesCheck.score}/30</Badge>
              </InlineStack>
            </InlineStack>
          </Card>

          {/* 1. Product Title Compatibility */}
          {showTitle && (
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between" blockAlign="center" wrap gap="200">
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={TextTitleIcon} />
                    <Text as="h3" variant="headingSm">
                      Product Title Compatibility
                    </Text>
                  </InlineStack>
                  <Badge tone={TONE[liveTitleCheck.status]}>
                    {`${statusDisplayLabel(liveTitleCheck.status)} · ${liveTitleCheck.score}/35`}
                  </Badge>
                </InlineStack>

                <TextField
                  label="Product title"
                  value={draftTitle}
                  onChange={(val) => {
                    setDraftTitle(val);
                    setSaveError(null);
                  }}
                  autoComplete="off"
                  helpText={`${liveTitleCheck.length} characters · optimal range is 30–60 chars`}
                  showCharacterCount
                  maxLength={120}
                />

                {product.checks.title.status !== 'pass' &&
                  suggestedTitle &&
                  suggestedTitle !== draftTitle && (
                    <div className="seo-metric-box">
                      <InlineStack align="space-between" blockAlign="center" gap="200" wrap>
                        <BlockStack gap="050">
                          <Text as="span" variant="bodyXs" fontWeight="semibold" tone="subdued">
                            Suggested title ({suggestedTitle.length} chars)
                          </Text>
                          <Text as="span" variant="bodySm">
                            {suggestedTitle}
                          </Text>
                        </BlockStack>
                        <Button size="slim" icon={MagicIcon} onClick={handleUseTitleSuggestion}>
                          Use suggestion
                        </Button>
                      </InlineStack>
                    </div>
                  )}

                <ProgressBar
                  progress={Math.min(100, Math.round((liveTitleCheck.length / 70) * 100))}
                  size="small"
                  tone={BAR_TONE[liveTitleCheck.status]}
                />

                {liveTitleCheck.issues.length === 0 ? (
                  <Banner tone="success">
                    <Text as="p" variant="bodySm">{liveTitleCheck.reason}</Text>
                  </Banner>
                ) : (
                  <BlockStack gap="200">
                    {liveTitleCheck.issues.map((issue) => (
                      <Banner
                        key={issue.code}
                        tone={issue.severity === 'fail' ? 'critical' : 'warning'}
                        title={issue.label}
                      >
                        <BlockStack gap="100">
                          <Text as="p" variant="bodySm">{issue.message}</Text>
                          <Text as="p" variant="bodyXs" tone="subdued">
                            Fix hint: {issue.fixHint}
                          </Text>
                        </BlockStack>
                      </Banner>
                    ))}
                  </BlockStack>
                )}

                <BlockStack gap="200">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text as="span" variant="bodyXs" fontWeight="semibold" tone="subdued">
                      Google search preview
                    </Text>
                    <ButtonGroup variant="segmented">
                      <Button
                        size="micro"
                        pressed={serpDevice === 'desktop'}
                        onClick={() => setSerpDevice('desktop')}
                      >
                        Desktop
                      </Button>
                      <Button
                        size="micro"
                        pressed={serpDevice === 'mobile'}
                        onClick={() => setSerpDevice('mobile')}
                      >
                        Mobile
                      </Button>
                    </ButtonGroup>
                  </InlineStack>
                  <div className={`seo-serp-box ${serpDevice === 'mobile' ? 'is-mobile' : ''}`}>
                    <div className="seo-serp-url">
                      https://{storeDomain}/products/{product.handle}
                    </div>
                    <p className="seo-serp-title">
                      {draftTitle.trim().length > (serpDevice === 'mobile' ? 54 : 62)
                        ? `${draftTitle.trim().slice(0, serpDevice === 'mobile' ? 52 : 60)}...`
                        : draftTitle.trim() || 'Untitled Product'}
                    </p>
                    <p className="seo-serp-snippet">
                      {plainDesc || 'No product description yet — add 150+ characters for richer search snippets.'}
                    </p>
                  </div>
                </BlockStack>
              </BlockStack>
            </Card>
          )}

          {/* 2. Description Health (Editable) */}
          {showDesc && (
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between" blockAlign="center" wrap gap="200">
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={TextAlignLeftIcon} />
                    <Text as="h3" variant="headingSm">
                      Description Health
                    </Text>
                  </InlineStack>
                  <Badge tone={TONE[liveDescCheck.status]}>
                    {`${getDescriptionHealthLabel(liveDescCheck)} · ${liveDescCheck.score}/35`}
                  </Badge>
                </InlineStack>

                <InlineGrid columns={{ xs: 2, sm: 4 }} gap="200">
                  <div className="seo-metric-box">
                    <Text as="p" variant="bodyXs" tone="subdued">Characters</Text>
                    <Text as="p" variant="headingMd" numeric>{liveDescCheck.length}</Text>
                  </div>
                  <div className="seo-metric-box">
                    <Text as="p" variant="bodyXs" tone="subdued">Words</Text>
                    <Text as="p" variant="headingMd" numeric>{liveDescCheck.wordCount}</Text>
                  </div>
                  <div className="seo-metric-box">
                    <Text as="p" variant="bodyXs" tone="subdued">Structure</Text>
                    <Text as="p" variant="headingMd">
                      {liveDescCheck.hasHtmlStructure ? 'Clean' : 'Plain'}
                    </Text>
                  </div>
                  <div className="seo-metric-box">
                    <Text as="p" variant="bodyXs" tone="subdued">Markup</Text>
                    <Text as="p" variant="headingMd">
                      {liveDescCheck.hasCleanMarkup ? 'Valid' : 'Issues'}
                    </Text>
                  </div>
                </InlineGrid>

                {liveDescCheck.issues.length === 0 ? (
                  <Banner tone="success">
                    <Text as="p" variant="bodySm">{liveDescCheck.reason}</Text>
                  </Banner>
                ) : (
                  <BlockStack gap="200">
                    {liveDescCheck.issues.map((issue) => (
                      <Banner
                        key={issue.code}
                        tone={issue.severity === 'fail' ? 'critical' : 'warning'}
                        title={issue.label}
                      >
                        <BlockStack gap="100">
                          <Text as="p" variant="bodySm">{issue.message}</Text>
                          <Text as="p" variant="bodyXs" tone="subdued">
                            Fix hint: {issue.fixHint}
                          </Text>
                        </BlockStack>
                      </Banner>
                    ))}
                  </BlockStack>
                )}

                {descFromTemplate && (
                  <Banner tone="info">
                    <Text as="p" variant="bodySm">
                      Draft template loaded from existing product fields — review and edit placeholders
                      with verified specs before saving.
                    </Text>
                  </Banner>
                )}

                <BlockStack gap="200">
                  <InlineStack align="space-between" blockAlign="center" wrap gap="200">
                    <Text as="span" variant="bodyXs" fontWeight="semibold" tone="subdued">
                      Product description (HTML or text)
                    </Text>
                    <InlineStack gap="200" blockAlign="center">
                      <Button
                        size="micro"
                        icon={MagicIcon}
                        onClick={handleUseDescSuggestion}
                      >
                        Use suggestion
                      </Button>
                      <ButtonGroup variant="segmented">
                        <Button
                          size="micro"
                          pressed={descView === 'edit'}
                          onClick={() => setDescView('edit')}
                        >
                          Edit
                        </Button>
                        <Button
                          size="micro"
                          pressed={descView === 'rendered'}
                          onClick={() => setDescView('rendered')}
                        >
                          Rendered
                        </Button>
                      </ButtonGroup>
                    </InlineStack>
                  </InlineStack>

                  {descView === 'edit' ? (
                    <TextField
                      label="Product description HTML"
                      labelHidden
                      multiline={6}
                      monospaced
                      value={draftDesc}
                      onChange={(val) => {
                        setDraftDesc(val);
                        setSaveError(null);
                      }}
                      autoComplete="off"
                      placeholder="<p>Describe your product clearly...</p>"
                      helpText={`${liveDescCheck.length} plain-text chars · ${liveDescCheck.wordCount} words (min 150 chars recommended)`}
                    />
                  ) : (
                    <div className="seo-desc-box">
                      {!plainDesc ? (
                        <Text as="span" variant="bodySm" tone="subdued">
                          This product currently has no description copy.
                        </Text>
                      ) : (
                        <div
                          dangerouslySetInnerHTML={{
                            __html: sanitizeDisplayHtml(draftDesc),
                          }}
                        />
                      )}
                    </div>
                  )}
                </BlockStack>
              </BlockStack>
            </Card>
          )}

          {/* 3. Image Alt-Tag Coverage */}
          {showImages && (
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between" blockAlign="center" wrap gap="200">
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={ImageIcon} />
                    <Text as="h3" variant="headingSm">
                      Image Alt-Tag Coverage
                    </Text>
                  </InlineStack>
                  <Badge tone={TONE[liveImagesCheck.status]}>
                    {`${liveImagesCheck.presentCount}/${liveImagesCheck.totalCount} tagged · ${liveImagesCheck.score}/30`}
                  </Badge>
                </InlineStack>

                <InlineStack align="space-between" blockAlign="center" wrap gap="200">
                  <Text as="p" variant="bodySm" tone="subdued">
                    {liveImagesCheck.reason}
                  </Text>
                  {(liveImagesCheck.missingCount > 0 || liveImagesCheck.lowQualityCount > 0) && (
                    <Button size="slim" icon={MagicIcon} onClick={applyAllSuggestedAlts}>
                      Fill suggested alts
                    </Button>
                  )}
                </InlineStack>

                {liveImagesCheck.items.length === 0 ? (
                  <Banner tone="warning">
                    <Text as="p" variant="bodySm">
                      No product images uploaded yet. Upload photos with descriptive alt text.
                    </Text>
                  </Banner>
                ) : (
                  <BlockStack gap="200">
                    {liveImagesCheck.items.map((img, idx) => {
                      const currentAlt = draftAlts[img.id] ?? img.altText;
                      const cardCls =
                        img.status === 'fail'
                          ? 'is-fail'
                          : img.status === 'warning'
                          ? 'is-warning'
                          : '';

                      return (
                        <div key={img.id} className={`seo-alt-card ${cardCls}`}>
                          <Thumbnail
                            size="large"
                            alt={currentAlt || img.filename}
                            source={() => (
                              <div className="seo-thumb-fill">
                                <SmartImage
                                  url={img.url}
                                  alt={currentAlt || img.filename}
                                  artVariant={product.artVariant}
                                  angle={img.angle ?? idx % 3}
                                />
                              </div>
                            )}
                          />
                          <BlockStack gap="200">
                            <InlineStack align="space-between" blockAlign="center" gap="200">
                              <span className="seo-alt-filename" title={img.filename}>
                                #{img.position} {img.filename}
                              </span>
                              <Badge tone={TONE[img.status]}>
                                {img.status === 'pass'
                                  ? 'Alt present'
                                  : img.status === 'warning'
                                  ? 'Weak alt'
                                  : 'Missing alt'}
                              </Badge>
                            </InlineStack>

                            <TextField
                              label={`Alt text for ${img.filename}`}
                              labelHidden
                              value={currentAlt}
                              maxLength={512}
                              onChange={(val) =>
                                setDraftAlts((prev) => ({ ...prev, [img.id]: val }))
                              }
                              placeholder="Describe product, color, material, and angle..."
                              autoComplete="off"
                            />

                            <InlineStack align="space-between" blockAlign="center" wrap gap="200">
                              <Text as="span" variant="bodyXs" tone="subdued">
                                {img.status === 'pass'
                                  ? `${currentAlt.length} chars · Ready for search & screen readers`
                                  : img.reason}
                              </Text>
                              {img.status !== 'pass' && img.suggestedAlt && (
                                <Button
                                  size="micro"
                                  variant="plain"
                                  onClick={() =>
                                    setDraftAlts((prev) => ({
                                      ...prev,
                                      [img.id]: img.suggestedAlt,
                                    }))
                                  }
                                >
                                  Use suggestion
                                </Button>
                              )}
                            </InlineStack>
                          </BlockStack>
                        </div>
                      );
                    })}
                  </BlockStack>
                )}
              </BlockStack>
            </Card>
          )}
        </div>

        {/* Sticky Footer with Inline Save Confirmation */}
        <div className="seo-drawer-footer">
          {confirmOpen && hasWritableChanges && (
            <div className="seo-drawer-confirm" role="alert">
              <Text as="span" variant="bodySm" fontWeight="medium">
                {sourceMode === 'demo'
                  ? `Apply updated ${changedFieldsSummary} to this product in local demo mode?`
                  : `Apply updated ${changedFieldsSummary} directly to this product in Shopify?`}
              </Text>
              <InlineStack gap="200">
                <Button size="slim" disabled={saving} onClick={() => setConfirmOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="slim"
                  loading={saving}
                  onClick={handleConfirmSave}
                >
                  Confirm save
                </Button>
              </InlineStack>
            </div>
          )}

          <div className="seo-drawer-footer-row">
            <InlineStack gap="200" blockAlign="center">
              {adminUrl ? (
                <Button
                  variant="plain"
                  size="slim"
                  icon={ExternalIcon}
                  url={adminUrl}
                  target="_top"
                >
                  Open in Admin
                </Button>
              ) : (
                <Text as="span" variant="bodyXs" tone="subdued">
                  {hasWritableChanges
                    ? `Unsaved: ${changedFieldsSummary}`
                    : 'No unsaved changes'}
                </Text>
              )}
            </InlineStack>

            <InlineStack gap="200">
              {hasDraftChanges && (
                <Button size="slim" icon={ResetIcon} disabled={saving} onClick={resetDrafts}>
                  Reset
                </Button>
              )}
              <Button size="slim" icon={ClipboardIcon} disabled={saving} onClick={copyFixPlan}>
                Copy fix plan
              </Button>
              <Button
                variant="primary"
                size="slim"
                disabled={saveDisabled}
                onClick={() => {
                  setSaveError(null);
                  setConfirmOpen(true);
                }}
              >
                {saveButtonLabel}
              </Button>
            </InlineStack>
          </div>
        </div>
      </aside>
    </div>
  );
}
