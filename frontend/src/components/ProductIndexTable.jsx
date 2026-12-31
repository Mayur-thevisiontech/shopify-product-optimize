import React, { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  BlockStack,
  Card,
  ChoiceList,
  EmptySearchResult,
  IndexFilters,
  IndexTable,
  InlineStack,
  Pagination,
  ProgressBar,
  SkeletonBodyText,
  Text,
  Thumbnail,
  useIndexResourceState,
  useSetIndexFiltersMode,
} from '@shopify/polaris';
import { ClipboardIcon, ExportIcon } from '@shopify/polaris-icons';
import { SmartImage } from './SmartImage.jsx';
import {
  formatRelativeDate,
  getAltSummary,
  getDescriptionHealthLabel,
  getDescriptionSummary,
  getTitleSummary,
} from '../utils/seoRules.js';

const STATUS_BADGE_TONE = {
  pass: 'success',
  warning: 'attention',
  fail: 'critical',
};

const PROGRESS_TONE = {
  pass: 'success',
  warning: 'highlight',
  fail: 'critical',
};

const STATUS_TABS = ['all', 'fail', 'warning', 'pass'];
const PAGE_SIZE = 50;

export function ProductIndexTable({
  products,
  allProductsSummary,
  loading,
  selectedId,
  statusFilter,
  onStatusChange,
  searchQuery,
  onSearchChange,
  issueFilter,
  onIssueChange,
  vendorFilter,
  onVendorChange,
  productStatusFilter,
  onProductStatusChange,
  vendors,
  sortSelected,
  onSortChange,
  onResetFilters,
  onSelectProduct,
  onExportSelected,
  onCopyBulkChecklist,
}) {
  const { mode, setMode } = useSetIndexFiltersMode();
  const [selectedTab, setSelectedTab] = useState(() =>
    Math.max(0, STATUS_TABS.indexOf(statusFilter))
  );
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const idx = STATUS_TABS.indexOf(statusFilter);
    if (idx >= 0 && idx !== selectedTab) setSelectedTab(idx);
  }, [statusFilter, selectedTab]);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, searchQuery, issueFilter, vendorFilter, productStatusFilter, sortSelected]);

  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedProducts = products.slice(startIndex, startIndex + PAGE_SIZE);
  const rangeStart = products.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + PAGE_SIZE, products.length);

  const resourceName = { singular: 'product', plural: 'products' };
  const {
    selectedResources,
    allResourcesSelected,
    handleSelectionChange,
    clearSelection,
  } = useIndexResourceState(paginatedProducts);

  const tabs = [
    {
      id: 'all',
      content: `All (${allProductsSummary.totalProducts})`,
      accessibilityLabel: 'All products',
      onAction: () => onStatusChange('all'),
    },
    {
      id: 'fail',
      content: `Failing (${allProductsSummary.statusCounts.fail})`,
      accessibilityLabel: 'Failing products',
      onAction: () => onStatusChange('fail'),
    },
    {
      id: 'warning',
      content: `Warnings (${allProductsSummary.statusCounts.warning})`,
      accessibilityLabel: 'Warning products',
      onAction: () => onStatusChange('warning'),
    },
    {
      id: 'pass',
      content: `Passing (${allProductsSummary.statusCounts.pass})`,
      accessibilityLabel: 'Passing products',
      onAction: () => onStatusChange('pass'),
    },
  ];

  const sortOptions = [
    { label: 'SEO score', value: 'score asc', directionLabel: 'Lowest first' },
    { label: 'SEO score', value: 'score desc', directionLabel: 'Highest first' },
    { label: 'Product title', value: 'title asc', directionLabel: 'A–Z' },
    { label: 'Product title', value: 'title desc', directionLabel: 'Z–A' },
    { label: 'Alt coverage', value: 'alt asc', directionLabel: 'Lowest first' },
    { label: 'Updated', value: 'updatedAt desc', directionLabel: 'Newest first' },
  ];

  const filters = [
    {
      key: 'issueType',
      label: 'Issue type',
      shortcut: true,
      filter: (
        <ChoiceList
          title="Issue type"
          titleHidden
          choices={[
            { label: 'Title issues', value: 'title' },
            { label: 'Description issues', value: 'description' },
            { label: 'All alt-tag issues', value: 'alt' },
            { label: 'Missing alt tags only', value: 'missing-alt' },
          ]}
          selected={issueFilter === 'all' ? [] : [issueFilter]}
          onChange={(vals) => onIssueChange(vals[0] || 'all')}
        />
      ),
    },
    {
      key: 'vendor',
      label: 'Vendor',
      shortcut: true,
      filter: (
        <ChoiceList
          title="Vendor"
          titleHidden
          choices={vendors.map((v) => ({ label: v, value: v }))}
          selected={vendorFilter === 'all' ? [] : [vendorFilter]}
          onChange={(vals) => onVendorChange(vals[0] || 'all')}
        />
      ),
    },
    {
      key: 'productStatus',
      label: 'Product status',
      filter: (
        <ChoiceList
          title="Product status"
          titleHidden
          choices={[
            { label: 'Active', value: 'ACTIVE' },
            { label: 'Draft', value: 'DRAFT' },
            { label: 'Archived', value: 'ARCHIVED' },
          ]}
          selected={productStatusFilter === 'all' ? [] : [productStatusFilter]}
          onChange={(vals) => onProductStatusChange(vals[0] || 'all')}
        />
      ),
    },
  ];

  const appliedFilters = [];
  if (issueFilter !== 'all') {
    const labelMap = {
      title: 'Title issues',
      description: 'Description issues',
      alt: 'Alt-tag issues',
      'missing-alt': 'Missing alt tags',
    };
    appliedFilters.push({
      key: 'issueType',
      label: labelMap[issueFilter] || issueFilter,
      onRemove: () => onIssueChange('all'),
    });
  }
  if (vendorFilter !== 'all') {
    appliedFilters.push({
      key: 'vendor',
      label: `Vendor: ${vendorFilter}`,
      onRemove: () => onVendorChange('all'),
    });
  }
  if (productStatusFilter !== 'all') {
    appliedFilters.push({
      key: 'productStatus',
      label: `Status: ${productStatusFilter}`,
      onRemove: () => onProductStatusChange('all'),
    });
  }

  const promotedBulkActions = [
    {
      content: 'Export selected CSV',
      icon: ExportIcon,
      onAction: () => {
        onExportSelected(selectedResources);
        clearSelection();
      },
    },
    {
      content: 'Copy fix checklist',
      icon: ClipboardIcon,
      onAction: () => {
        onCopyBulkChecklist(selectedResources);
        clearSelection();
      },
    },
  ];

  const handleClearAll = useCallback(() => {
    onResetFilters();
    clearSelection();
  }, [clearSelection, onResetFilters]);

  const rowMarkup = paginatedProducts.map((product, index) => {
    const titleCheck = product.checks.title;
    const descCheck = product.checks.description;
    const imgCheck = product.checks.images;
    const firstImg = imgCheck.items[0];
    const isOpen = selectedId === product.id;

    return (
      <IndexTable.Row
        id={product.id}
        key={product.id}
        selected={selectedResources.includes(product.id) || isOpen}
        position={index}
        onClick={() => onSelectProduct(product.id)}
      >
        <IndexTable.Cell>
          <InlineStack gap="300" blockAlign="center" wrap={false}>
            <Thumbnail
              size="small"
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
              <div className="seo-product-title" title={product.title}>
                <Text as="span" variant="bodyMd" fontWeight="semibold">
                  {product.title}
                </Text>
              </div>
              <InlineStack gap="150" blockAlign="center" wrap={false}>
                <Text as="span" variant="bodyXs" tone="subdued">
                  {product.vendor}
                  {product.productType ? ` · ${product.productType}` : ''}
                </Text>
                {product.productStatus === 'DRAFT' && (
                  <Badge tone="info" size="small">Draft</Badge>
                )}
              </InlineStack>
            </BlockStack>
          </InlineStack>
        </IndexTable.Cell>

        <IndexTable.Cell>
          <div style={{ minWidth: 96 }}>
            <BlockStack gap="100">
              <InlineStack gap="100" blockAlign="baseline">
                <Text as="span" variant="bodyMd" fontWeight="semibold" numeric>
                  {product.score}
                </Text>
                <Text as="span" variant="bodyXs" tone="subdued">
                  / 100
                </Text>
              </InlineStack>
              <ProgressBar
                progress={product.score}
                size="small"
                tone={PROGRESS_TONE[product.status]}
              />
            </BlockStack>
          </div>
        </IndexTable.Cell>

        <IndexTable.Cell>
          <BlockStack gap="100" inlineAlign="start">
            <Badge tone={STATUS_BADGE_TONE[titleCheck.status]}>
              {titleCheck.status === 'pass'
                ? 'Pass'
                : titleCheck.status === 'warning'
                ? 'Warning'
                : 'Fail'}
            </Badge>
            <div className="seo-subtext" title={titleCheck.reason}>
              <Text as="span" variant="bodyXs" tone="subdued" numeric>
                {getTitleSummary(titleCheck)}
              </Text>
            </div>
          </BlockStack>
        </IndexTable.Cell>

        <IndexTable.Cell>
          <BlockStack gap="100" inlineAlign="start">
            <Badge tone={STATUS_BADGE_TONE[descCheck.status]}>
              {getDescriptionHealthLabel(descCheck)}
            </Badge>
            <div className="seo-subtext" title={descCheck.reason}>
              <Text as="span" variant="bodyXs" tone="subdued" numeric>
                {getDescriptionSummary(descCheck)}
              </Text>
            </div>
          </BlockStack>
        </IndexTable.Cell>

        <IndexTable.Cell>
          <BlockStack gap="100" inlineAlign="start">
            <InlineStack gap="150" blockAlign="center" wrap={false}>
              <Badge tone={STATUS_BADGE_TONE[imgCheck.status]}>
                {`${imgCheck.coveragePercent}%`}
              </Badge>
              <div className="seo-alt-dots" aria-hidden="true">
                {imgCheck.items.slice(0, 5).map((img) => (
                  <span
                    key={img.id}
                    className={`seo-alt-dot ${img.status}`}
                    title={`${img.filename}: ${img.hasAlt ? img.altText : 'Missing alt text'}`}
                  />
                ))}
              </div>
            </InlineStack>
            <div className="seo-subtext" title={imgCheck.reason}>
              <Text as="span" variant="bodyXs" tone="subdued" numeric>
                {getAltSummary(imgCheck)}
              </Text>
            </div>
          </BlockStack>
        </IndexTable.Cell>

        <IndexTable.Cell>
          <Text as="span" variant="bodyXs" tone="subdued" numeric>
            {formatRelativeDate(product.updatedAt)}
          </Text>
        </IndexTable.Cell>
      </IndexTable.Row>
    );
  });

  const emptyStateMarkup = (
    <EmptySearchResult
      title="No products match these filters"
      description="Clear your search query or change the issue filter to inspect the rest of your catalog."
      withIllustration
    />
  );

  return (
    <Card padding="0">
      <IndexFilters
        sortOptions={sortOptions}
        sortSelected={sortSelected}
        queryValue={searchQuery}
        queryPlaceholder="Search by title, handle, vendor, SKU, or issue..."
        onQueryChange={onSearchChange}
        onQueryClear={() => onSearchChange('')}
        onSort={onSortChange}
        tabs={tabs}
        selected={selectedTab}
        onSelect={(idx) => {
          setSelectedTab(idx);
          onStatusChange(STATUS_TABS[idx] || 'all');
        }}
        filters={filters}
        appliedFilters={appliedFilters}
        onClearAll={handleClearAll}
        mode={mode}
        setMode={setMode}
        canCreateNewView={false}
        disableStickyMode
        cancelAction={{
          onAction: () => {},
          disabled: false,
          loading: false,
        }}
      />

      {loading ? (
        <div style={{ padding: '20px' }}>
          <SkeletonBodyText lines={8} />
        </div>
      ) : (
        <>
          <div className="seo-desktop-table">
            <IndexTable
              resourceName={resourceName}
              itemCount={paginatedProducts.length}
              selectedItemsCount={allResourcesSelected ? 'All' : selectedResources.length}
              onSelectionChange={handleSelectionChange}
              promotedBulkActions={promotedBulkActions}
              emptyState={emptyStateMarkup}
              pagination={
                products.length > PAGE_SIZE
                  ? {
                      hasPrevious: safePage > 1,
                      hasNext: safePage < totalPages,
                      onPrevious: () => setCurrentPage((p) => Math.max(1, p - 1)),
                      onNext: () => setCurrentPage((p) => Math.min(totalPages, p + 1)),
                      label: `${rangeStart}–${rangeEnd} of ${products.length} products`,
                    }
                  : undefined
              }
              headings={[
                { title: 'Product' },
                { title: 'SEO score' },
                { title: 'Title check' },
                { title: 'Description health' },
                { title: 'Image alt tags' },
                { title: 'Updated' },
              ]}
            >
              {rowMarkup}
            </IndexTable>
          </div>

          {/* Mobile responsive card list */}
          <div className="seo-mobile-list">
            {paginatedProducts.length === 0 ? (
              <div style={{ padding: '32px 16px' }}>{emptyStateMarkup}</div>
            ) : (
              <>
                {paginatedProducts.map((product) => {
                const firstImg = product.checks.images.items[0];
                return (
                  <button
                    key={product.id}
                    type="button"
                    className={`seo-mobile-item ${selectedId === product.id ? 'is-selected' : ''}`}
                    onClick={() => onSelectProduct(product.id)}
                  >
                    <InlineStack align="space-between" blockAlign="center" wrap={false} gap="300">
                      <InlineStack gap="300" blockAlign="center" wrap={false}>
                        <Thumbnail
                          size="small"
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
                          <Text as="span" variant="bodyMd" fontWeight="semibold">
                            {product.title}
                          </Text>
                          <Text as="span" variant="bodyXs" tone="subdued">
                            {product.vendor}
                          </Text>
                        </BlockStack>
                      </InlineStack>
                      <BlockStack inlineAlign="end" gap="050">
                        <Text as="span" variant="headingMd" numeric>
                          {product.score}
                        </Text>
                        <Text as="span" variant="bodyXs" tone="subdued">
                          Score
                        </Text>
                      </BlockStack>
                    </InlineStack>

                    <div className="seo-mobile-checks">
                      <BlockStack gap="100" inlineAlign="start">
                        <Text as="span" variant="bodyXs" tone="subdued">Title</Text>
                        <Badge tone={STATUS_BADGE_TONE[product.checks.title.status]}>
                          {product.checks.title.status === 'pass'
                            ? 'Pass'
                            : product.checks.title.status === 'warning'
                            ? 'Warn'
                            : 'Fail'}
                        </Badge>
                        <Text as="span" variant="bodyXs" tone="subdued" numeric>
                          {product.checks.title.length} chars
                        </Text>
                      </BlockStack>

                      <BlockStack gap="100" inlineAlign="start">
                        <Text as="span" variant="bodyXs" tone="subdued">Description</Text>
                        <Badge tone={STATUS_BADGE_TONE[product.checks.description.status]}>
                          {product.checks.description.status === 'pass'
                            ? 'Healthy'
                            : product.checks.description.status === 'warning'
                            ? 'Polish'
                            : 'Fail'}
                        </Badge>
                        <Text as="span" variant="bodyXs" tone="subdued" numeric>
                          {product.checks.description.wordCount} words
                        </Text>
                      </BlockStack>

                      <BlockStack gap="100" inlineAlign="start">
                        <Text as="span" variant="bodyXs" tone="subdued">Alt tags</Text>
                        <Badge tone={STATUS_BADGE_TONE[product.checks.images.status]}>
                          {`${product.checks.images.presentCount}/${product.checks.images.totalCount}`}
                        </Badge>
                        <Text as="span" variant="bodyXs" tone="subdued" numeric>
                          {product.checks.images.missingCount > 0
                            ? `${product.checks.images.missingCount} missing`
                            : 'Complete'}
                        </Text>
                      </BlockStack>
                    </div>
                  </button>
                );
              })}
                {totalPages > 1 && (
                  <div style={{ padding: '12px 16px', display: 'flex', justifyContent: 'center' }}>
                    <Pagination
                      hasPrevious={safePage > 1}
                      hasNext={safePage < totalPages}
                      onPrevious={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      onNext={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      label={`${rangeStart}–${rangeEnd} of ${products.length}`}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
