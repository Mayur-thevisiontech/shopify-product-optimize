import React, { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Banner,
  BlockStack,
  Checkbox,
  Divider,
  InlineStack,
  List,
  Modal,
  ProgressBar,
  Text,
} from '@shopify/polaris';
import { buildFixAllPlan } from '../utils/suggestions.js';
import { bulkSaveProductSeo } from '../services/seoApi.js';

const BATCH_SIZE = 10;
const PREVIEW_LIMIT = 15;

export function FixAllModal({
  open,
  onClose,
  products,
  sourceMode,
  canWriteProducts,
  canWriteFiles,
  onBulkSaved,
}) {
  const [fixTitles, setFixTitles] = useState(true);
  const [fixDescriptions, setFixDescriptions] = useState(true);
  const [fixImages, setFixImages] = useState(true);

  const [phase, setPhase] = useState('review'); // 'review' | 'running' | 'done'
  const [processed, setProcessed] = useState(0);
  const [totalToRun, setTotalToRun] = useState(0);
  const [succeededCount, setSucceededCount] = useState(0);
  const [failedItems, setFailedItems] = useState([]);
  const [fatalError, setFatalError] = useState(null);

  useEffect(() => {
    if (open) {
      setFixTitles(true);
      setFixDescriptions(true);
      setFixImages(true);
      setPhase('review');
      setProcessed(0);
      setTotalToRun(0);
      setSucceededCount(0);
      setFailedItems([]);
      setFatalError(null);
    }
  }, [open]);

  // Available counts across the entire catalog regardless of checkbox toggle
  const maxPlan = useMemo(
    () => buildFixAllPlan(products, { fixTitles: true, fixDescriptions: true, fixImages: true }),
    [products]
  );

  // Active plan reflecting user's selected checkboxes
  const activePlan = useMemo(
    () => buildFixAllPlan(products, { fixTitles, fixDescriptions, fixImages }),
    [fixDescriptions, fixImages, fixTitles, products]
  );

  const missingProductScope =
    !canWriteProducts &&
    ((fixTitles && activePlan.counts.titles > 0) ||
      (fixDescriptions && activePlan.counts.descriptions > 0));
  const missingFilesScope =
    !canWriteFiles && fixImages && activePlan.counts.imageAlts > 0;

  const isRunning = phase === 'running';
  const canConfirm =
    activePlan.entries.length > 0 &&
    !missingProductScope &&
    !missingFilesScope &&
    !isRunning;

  const handleConfirm = async () => {
    if (!canConfirm) return;

    const entries = activePlan.entries;
    const total = entries.length;
    setPhase('running');
    setTotalToRun(total);
    setProcessed(0);
    setSucceededCount(0);
    setFailedItems([]);
    setFatalError(null);

    const productTitleMap = new Map(products.map((p) => [p.id, p.title]));
    const updatedProducts = [];
    const failures = [];
    let okTotal = 0;
    let doneCount = 0;
    let resolvedSource = sourceMode;

    try {
      for (let i = 0; i < total; i += BATCH_SIZE) {
        const chunkEntries = entries.slice(i, i + BATCH_SIZE);
        const chunkPayloads = chunkEntries.map((e) => e.payload);

        try {
          const response = await bulkSaveProductSeo(chunkPayloads, {
            sourceMode,
            currentProducts: products,
          });
          resolvedSource = response.appliedTo || response.source || sourceMode;

          for (const res of response.results || []) {
            if (res.ok && res.product) {
              okTotal += 1;
              updatedProducts.push(res.product);
            } else {
              failures.push({
                id: res.id,
                title: productTitleMap.get(res.id) || res.id,
                reason:
                  (typeof res.error === 'string' ? res.error : res.error?.message) ||
                  'Update failed',
              });
            }
          }
        } catch (err) {
          // Record whole chunk failure so remaining chunks can continue or summarize cleanly
          for (const entry of chunkEntries) {
            failures.push({
              id: entry.productId,
              title: entry.productTitle,
              reason: err?.message || 'Batch request failed',
            });
          }
          if (err?.status === 403 || err?.code === 'MISSING_WRITE_SCOPE') {
            setFatalError(
              err.message || 'Missing required Shopify permission scope to complete bulk updates.'
            );
            doneCount += chunkEntries.length;
            setProcessed(doneCount);
            setSucceededCount(okTotal);
            setFailedItems(failures);
            break;
          }
        }

        doneCount += chunkEntries.length;
        setProcessed(doneCount);
        setSucceededCount(okTotal);
        setFailedItems([...failures]);
      }
    } finally {
      setPhase('done');
      if (updatedProducts.length > 0) {
        onBulkSaved(updatedProducts, {
          succeeded: okTotal,
          failed: failures.length,
          source: resolvedSource,
        });
      }
    }
  };

  const progressPct = totalToRun > 0 ? Math.round((processed / totalToRun) * 100) : 0;

  let modalTitle = 'Fix all SEO issues';
  let primaryAction;
  let secondaryActions;

  if (phase === 'review') {
    primaryAction = {
      content:
        sourceMode === 'demo'
          ? `Confirm demo update (${activePlan.counts.products})`
          : `Confirm & update store (${activePlan.counts.products})`,
      disabled: !canConfirm,
      onAction: handleConfirm,
    };
    secondaryActions = [{ content: 'Cancel', onAction: onClose }];
  } else if (phase === 'running') {
    modalTitle = 'Updating products...';
    primaryAction = {
      content: `Updating ${processed} / ${totalToRun}...`,
      loading: true,
      disabled: true,
    };
    secondaryActions = [];
  } else {
    modalTitle = 'Bulk SEO update complete';
    primaryAction = {
      content: 'Done',
      onAction: onClose,
    };
    secondaryActions = [];
  }

  return (
    <Modal
      open={open}
      onClose={isRunning ? () => {} : onClose}
      title={modalTitle}
      primaryAction={primaryAction}
      secondaryActions={secondaryActions}
      size="large"
    >
      <Modal.Section>
        {phase === 'review' && (
          <BlockStack gap="400">
            <Text as="p" variant="bodyMd">
              OptiProduct prepared deterministic SEO fixes for{' '}
              <strong className="tabular">{activePlan.counts.products}</strong>{' '}
              {activePlan.counts.products === 1 ? 'product' : 'products'}. Already-passing fields
              are left untouched.
            </Text>

            {(missingProductScope || missingFilesScope) && (
              <Banner tone="warning" title="Missing Shopify write permission">
                <Text as="p" variant="bodySm">
                  {missingProductScope && missingFilesScope
                    ? 'Updating Titles/Descriptions requires write_products and updating Image alt tags requires write_files. Uncheck missing categories or approve both scopes first.'
                    : missingProductScope
                    ? 'Updating Titles and Descriptions requires write_products scope. Uncheck them or approve write_products and refresh your token.'
                    : 'Updating Image alt tags requires write_files scope. Uncheck Image alt tags or approve write_files and refresh your token.'}
                </Text>
              </Banner>
            )}

            <BlockStack gap="200">
              <Text as="h3" variant="headingXs" tone="subdued">
                Choose fields to update
              </Text>
              <InlineStack gap="400" wrap>
                <Checkbox
                  label={`Titles (${maxPlan.counts.titles} products)`}
                  checked={fixTitles}
                  disabled={maxPlan.counts.titles === 0}
                  onChange={setFixTitles}
                />
                <Checkbox
                  label={`Descriptions (${maxPlan.counts.descriptions} products)`}
                  checked={fixDescriptions}
                  disabled={maxPlan.counts.descriptions === 0}
                  onChange={setFixDescriptions}
                />
                <Checkbox
                  label={`Image alt tags (${maxPlan.counts.imageAlts} imgs across ${maxPlan.counts.imageProducts} products)`}
                  checked={fixImages}
                  disabled={maxPlan.counts.imageAlts === 0}
                  onChange={setFixImages}
                />
              </InlineStack>
            </BlockStack>

            {activePlan.counts.descriptions > 0 && (
              <Banner tone="info">
                <Text as="p" variant="bodySm">
                  Description suggestions are structured draft templates built from existing product
                  metadata (no invented specs). Review descriptions in Shopify or the audit drawer
                  when you want custom brand copy.
                </Text>
              </Banner>
            )}

            <Divider />

            <BlockStack gap="200">
              <InlineStack align="space-between" blockAlign="center">
                <Text as="h3" variant="headingXs" tone="subdued">
                  Preview affected products ({activePlan.counts.products})
                </Text>
                <Text as="span" variant="bodyXs" tone="subdued">
                  Sent in batches of {BATCH_SIZE}
                </Text>
              </InlineStack>

              {activePlan.entries.length === 0 ? (
                <Text as="p" variant="bodySm" tone="subdued">
                  Select at least one category with remaining SEO issues to run bulk fixes.
                </Text>
              ) : (
                <div className="seo-fixall-list">
                  {activePlan.entries.slice(0, PREVIEW_LIMIT).map((entry) => (
                    <div key={entry.productId} className="seo-fixall-row">
                      <div className="seo-fixall-title" title={entry.productTitle}>
                        <Text as="span" variant="bodySm" fontWeight="medium">
                          {entry.productTitle}
                        </Text>
                      </div>
                      <InlineStack gap="150" blockAlign="center" wrap={false}>
                        {entry.changesTitle && <Badge tone="info" size="small">Title</Badge>}
                        {entry.changesDescription && <Badge tone="info" size="small">Desc</Badge>}
                        {entry.imageFixCount > 0 && (
                          <Badge tone="info" size="small">
                            {`${entry.imageFixCount} ${entry.imageFixCount === 1 ? 'alt' : 'alts'}`}
                          </Badge>
                        )}
                        <Text as="span" variant="bodyXs" tone="subdued" numeric>
                          {entry.currentScore} → {entry.projectedScore}
                        </Text>
                      </InlineStack>
                    </div>
                  ))}
                  {activePlan.entries.length > PREVIEW_LIMIT && (
                    <div className="seo-fixall-row">
                      <Text as="span" variant="bodyXs" tone="subdued">
                        And {activePlan.entries.length - PREVIEW_LIMIT} more{' '}
                        {activePlan.entries.length - PREVIEW_LIMIT === 1 ? 'product' : 'products'}...
                      </Text>
                    </div>
                  )}
                </div>
              )}
            </BlockStack>
          </BlockStack>
        )}

        {phase === 'running' && (
          <BlockStack gap="400">
            <Text as="p" variant="bodyMd" numeric>
              Updated <strong>{processed}</strong> / <strong>{totalToRun}</strong> products
              {sourceMode === 'demo' ? ' (local demo mode)' : ' in Shopify'}...
            </Text>
            <ProgressBar progress={progressPct} size="medium" tone="highlight" />
            <InlineStack gap="300">
              <Badge tone="success">{`${succeededCount} succeeded`}</Badge>
              {failedItems.length > 0 && (
                <Badge tone="critical">{`${failedItems.length} failed`}</Badge>
              )}
            </InlineStack>
          </BlockStack>
        )}

        {phase === 'done' && (
          <BlockStack gap="400">
            <Banner
              tone={failedItems.length > 0 || fatalError ? 'warning' : 'success'}
              title={
                failedItems.length > 0 || fatalError
                  ? `Updated ${succeededCount} of ${totalToRun} products (${failedItems.length} failed)`
                  : `Successfully updated ${succeededCount} ${succeededCount === 1 ? 'product' : 'products'}`
              }
            >
              <Text as="p" variant="bodySm">
                {fatalError ||
                  (failedItems.length > 0
                    ? 'Catalog scores and KPIs have been refreshed for every product that succeeded. Review failed items below.'
                    : 'Catalog KPIs, health distribution, and product SEO scores have been refreshed.')}
              </Text>
            </Banner>

            <ProgressBar
              progress={100}
              size="small"
              tone={failedItems.length > 0 ? 'highlight' : 'success'}
            />

            {failedItems.length > 0 && (
              <BlockStack gap="200">
                <Text as="h3" variant="headingXs" tone="subdued">
                  Failed items ({failedItems.length})
                </Text>
                <List>
                  {failedItems.slice(0, 10).map((item) => (
                    <List.Item key={item.id}>
                      <strong>{item.title}:</strong> {item.reason}
                    </List.Item>
                  ))}
                  {failedItems.length > 10 && (
                    <List.Item>
                      And {failedItems.length - 10} more failed{' '}
                      {failedItems.length - 10 === 1 ? 'product' : 'products'}.
                    </List.Item>
                  )}
                </List>
              </BlockStack>
            )}
          </BlockStack>
        )}
      </Modal.Section>
    </Modal>
  );
}
