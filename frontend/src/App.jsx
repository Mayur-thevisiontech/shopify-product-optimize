import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Banner,
  BlockStack,
  Frame,
  InlineStack,
  Layout,
  Page,
  Text,
  Toast,
} from '@shopify/polaris';
import { ExportIcon, MagicIcon, RefreshIcon, StoreIcon } from '@shopify/polaris-icons';
import { CatalogOverview } from './components/CatalogOverview.jsx';
import { ProductIndexTable } from './components/ProductIndexTable.jsx';
import { ProductDrawer } from './components/ProductDrawer.jsx';
import { ConnectStoreModal } from './components/ConnectStoreModal.jsx';
import { FixAllModal } from './components/FixAllModal.jsx';
import { fetchProductDetail, fetchSeoAudit } from './services/seoApi.js';
import { buildAuditCsv, computeSummary, formatRelativeDate } from './utils/seoRules.js';
import { buildFixAllPlan } from './utils/suggestions.js';
import { getShopifyContext } from './utils/shopifyContext.js';

const STATUS_RANK = { fail: 0, warning: 1, pass: 2 };

export default function App() {
  const shopifyContext = useMemo(() => getShopifyContext(), []);
  const { isEmbedded } = shopifyContext;

  const [products, setProducts] = useState([]);
  const [store, setStore] = useState({
    name: shopifyContext.storeDomain || 'Northwood Goods',
    domain: shopifyContext.storeDomain || 'northwood-goods.myshopify.com',
  });
  const [sourceMode, setSourceMode] = useState('demo');
  const [canWriteProducts, setCanWriteProducts] = useState(true);
  const [canWriteFiles, setCanWriteFiles] = useState(true);
  const [grantedScopes, setGrantedScopes] = useState([]);
  const [fallbackReason, setFallbackReason] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [statusFilter, setStatusFilter] = useState('all');
  const [issueFilter, setIssueFilter] = useState('all');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [productStatusFilter, setProductStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortSelected, setSortSelected] = useState(['score asc']);

  const [selectedId, setSelectedId] = useState(null);
  const [detailOverlay, setDetailOverlay] = useState({});
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [fixAllModalOpen, setFixAllModalOpen] = useState(false);
  const [dismissBanner, setDismissBanner] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const notify = useCallback((msg) => {
    setToastMsg(msg);
  }, []);

  const loadAudit = useCallback(
    async ({ refresh = false } = {}) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);

      const result = await fetchSeoAudit({ refresh });
      setProducts(result.products);
      setStore(result.store);
      setSourceMode(result.source);
      setCanWriteProducts(Boolean(result.canWriteProducts));
      setCanWriteFiles(Boolean(result.canWriteFiles));
      setGrantedScopes(Array.isArray(result.grantedScopes) ? result.grantedScopes : []);
      setFallbackReason(result.fallbackReason);
      setLastSyncedAt(result.generatedAt);
      setLoading(false);
      setRefreshing(false);
      if (result.apiConnected) setDismissBanner(false);

      if (refresh) {
        notify(
          result.apiConnected
            ? `Synced ${result.products.length} products from backend API`
            : `Refreshed ${result.products.length} demo catalog products`
        );
      }
    },
    [notify]
  );

  useEffect(() => {
    loadAudit({ refresh: false });
  }, [loadAudit]);

  const handleSelectProduct = useCallback(
    async (id) => {
      setSelectedId(id);
      if (sourceMode !== 'demo' && !detailOverlay[id]) {
        const detail = await fetchProductDetail(id);
        if (detail) {
          setDetailOverlay((prev) => ({ ...prev, [id]: detail }));
        }
      }
    },
    [detailOverlay, sourceMode]
  );

  const summary = useMemo(() => computeSummary(products), [products]);

  const vendors = useMemo(() => {
    const set = new Set(products.map((p) => p.vendor).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (vendorFilter !== 'all' && p.vendor !== vendorFilter) return false;
      if (productStatusFilter !== 'all' && p.productStatus !== productStatusFilter) return false;
      if (issueFilter === 'title' && p.checks.title.status === 'pass') return false;
      if (issueFilter === 'description' && p.checks.description.status === 'pass') return false;
      if (issueFilter === 'alt' && p.checks.images.status === 'pass') return false;
      if (issueFilter === 'missing-alt' && p.checks.images.missingCount === 0) return false;

      if (q) {
        const haystack = [
          p.title,
          p.handle,
          p.sku,
          p.vendor,
          p.productType,
          ...p.issues.map((i) => `${i.label} ${i.message}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const [sortKey, sortDir] = (sortSelected[0] || 'score asc').split(' ');
    const mult = sortDir === 'desc' ? -1 : 1;

    return [...list].sort((a, b) => {
      if (sortKey === 'title') return a.title.localeCompare(b.title) * mult;
      if (sortKey === 'score') return (a.score - b.score) * mult || a.title.localeCompare(b.title);
      if (sortKey === 'alt') return (a.checks.images.coveragePercent - b.checks.images.coveragePercent) * mult;
      if (sortKey === 'updatedAt') {
        return (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * mult;
      }
      return (STATUS_RANK[a.status] - STATUS_RANK[b.status]) * mult;
    });
  }, [issueFilter, productStatusFilter, products, searchQuery, sortSelected, statusFilter, vendorFilter]);

  const handleResetFilters = useCallback(() => {
    setStatusFilter('all');
    setIssueFilter('all');
    setVendorFilter('all');
    setProductStatusFilter('all');
    setSearchQuery('');
  }, []);

  const exportRowsCsv = useCallback(
    (rows) => {
      const csv = buildAuditCsv(rows);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shopify-seo-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notify(`Exported ${rows.length} ${rows.length === 1 ? 'product' : 'products'} to CSV`);
    },
    [notify]
  );

  const handleExportSelected = useCallback(
    (ids) => {
      const idSet = new Set(ids);
      const rows = products.filter((p) => idSet.has(p.id));
      exportRowsCsv(rows);
    },
    [exportRowsCsv, products]
  );

  const handleCopyBulkChecklist = useCallback(
    async (ids) => {
      const idSet = new Set(ids);
      const rows = products.filter((p) => idSet.has(p.id));
      const lines = rows.map(
        (p) =>
          `- [${p.score}/100] ${p.title}: ${
            p.issues.length ? p.issues.map((i) => i.label).join('; ') : 'All checks passing'
          }`
      );
      try {
        await navigator.clipboard.writeText(lines.join('\n'));
        notify(`Copied SEO checklist for ${rows.length} products`);
      } catch {
        notify('Could not copy checklist automatically');
      }
    },
    [notify, products]
  );

  const handleProductSaved = useCallback(
    (updatedProduct, saveMeta = {}) => {
      setProducts((prev) =>
        prev.map((p) => (p.id === updatedProduct.id ? updatedProduct : p))
      );
      setDetailOverlay((prev) => ({
        ...prev,
        [updatedProduct.id]: updatedProduct,
      }));
      const modeLabel =
        saveMeta.source === 'shopify'
          ? 'Saved to Shopify'
          : saveMeta.source === 'demo'
          ? 'Saved in demo mode'
          : 'Saved in mock mode';
      notify(`${modeLabel} · score ${updatedProduct.score}/100`);
    },
    [notify]
  );

  const fixAllPlan = useMemo(
    () => buildFixAllPlan(products, { fixTitles: true, fixDescriptions: true, fixImages: true }),
    [products]
  );
  const fixableCount = fixAllPlan.counts.products;

  const handleBulkSaved = useCallback(
    (updatedProducts, meta = {}) => {
      if (Array.isArray(updatedProducts) && updatedProducts.length > 0) {
        const updatedMap = new Map(updatedProducts.map((p) => [p.id, p]));
        setProducts((prev) => prev.map((p) => updatedMap.get(p.id) || p));
        setDetailOverlay((prev) => {
          const next = { ...prev };
          for (const p of updatedProducts) {
            next[p.id] = p;
          }
          return next;
        });
      }
      const count = meta.succeeded ?? updatedProducts.length;
      if (count > 0) {
        notify(`Updated ${count} ${count === 1 ? 'product' : 'products'}`);
      }
    },
    [notify]
  );

  const selectedIndex = filteredProducts.findIndex((p) => p.id === selectedId);
  const selectedBase = selectedId ? products.find((p) => p.id === selectedId) || null : null;
  const selectedProduct = selectedBase ? detailOverlay[selectedBase.id] || selectedBase : null;

  const isShopify = sourceMode === 'shopify';
  const modeBadge = isShopify ? (
    <Badge tone="success">Live Shopify</Badge>
  ) : sourceMode === 'backend-mock' ? (
    <Badge tone="info">Backend API · Mock</Badge>
  ) : (
    <Badge tone="info">Demo preview</Badge>
  );

  const subtitle = `${store.domain} · ${
    lastSyncedAt
      ? `Audited ${formatRelativeDate(lastSyncedAt).replace(/^Just now$/, 'just now')}`
      : 'Loading catalog...'
  }`;

  const secondaryActions = [
    {
      content: 'Re-scan catalog',
      icon: RefreshIcon,
      loading: refreshing,
      onAction: () => loadAudit({ refresh: true }),
    },
    {
      content: 'Export CSV',
      icon: ExportIcon,
      disabled: loading || filteredProducts.length === 0,
      onAction: () => exportRowsCsv(filteredProducts),
    },
  ];
  if (!isEmbedded || !isShopify) {
    secondaryActions.push({
      content: isShopify ? 'Store connected' : 'Connect store',
      icon: StoreIcon,
      onAction: () => setConnectModalOpen(true),
    });
  }

  return (
    <Frame>
      <Page
        fullWidth={isEmbedded}
        title="OptiProduct"
        titleMetadata={modeBadge}
        subtitle={subtitle}
        primaryAction={{
          content: fixableCount > 0 ? `Fix all (${fixableCount})` : 'Fix all (0)',
          icon: MagicIcon,
          disabled: loading || fixableCount === 0,
          onAction: () => setFixAllModalOpen(true),
        }}
        secondaryActions={secondaryActions}
      >
        <Layout>
          {!isShopify && !dismissBanner && (
            <Layout.Section>
              <Banner
                tone="info"
                title={
                  sourceMode === 'backend-mock'
                    ? 'Connected to backend mock catalog'
                    : 'Previewing with demo catalog before connecting your development store'
                }
                action={{
                  content: 'Connect dev store steps',
                  onAction: () => setConnectModalOpen(true),
                }}
                secondaryAction={{
                  content: 'Retry API',
                  onAction: () => loadAudit({ refresh: true }),
                }}
                onDismiss={() => setDismissBanner(true)}
              >
                <Text as="p" variant="bodySm">
                  {fallbackReason ||
                    'Review this updated Shopify Polaris UI first. Once you approve it, we will connect your development store using read-only product access.'}
                </Text>
              </Banner>
            </Layout.Section>
          )}

          <Layout.Section>
            <CatalogOverview
              summary={summary}
              products={products}
              activeStatus={statusFilter}
              activeIssue={issueFilter}
              onFilterStatus={setStatusFilter}
              onFilterIssue={setIssueFilter}
            />
          </Layout.Section>

          <Layout.Section>
            <ProductIndexTable
              products={filteredProducts}
              allProductsSummary={summary}
              loading={loading}
              selectedId={selectedId}
              statusFilter={statusFilter}
              onStatusChange={setStatusFilter}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              issueFilter={issueFilter}
              onIssueChange={setIssueFilter}
              vendorFilter={vendorFilter}
              onVendorChange={setVendorFilter}
              productStatusFilter={productStatusFilter}
              onProductStatusChange={setProductStatusFilter}
              vendors={vendors}
              sortSelected={sortSelected}
              onSortChange={setSortSelected}
              onResetFilters={handleResetFilters}
              onSelectProduct={handleSelectProduct}
              onExportSelected={handleExportSelected}
              onCopyBulkChecklist={handleCopyBulkChecklist}
            />
          </Layout.Section>

          {!isEmbedded && (
            <Layout.Section>
              <div className="seo-footer-note">
                <InlineStack align="space-between" wrap gap="200">
                  <Text as="span" variant="bodyXs" tone="subdued">
                    Scoring weights: Title 35 pts · Description 35 pts · Image Alt Tags 30 pts
                  </Text>
                  <Text as="span" variant="bodyXs" tone="subdued">
                    OptiProduct · Title, Description &amp; Alt-Tag editor
                  </Text>
                </InlineStack>
              </div>
            </Layout.Section>
          )}
        </Layout>
      </Page>

      {selectedProduct && (
        <ProductDrawer
          product={selectedProduct}
          storeDomain={store.domain}
          sourceMode={sourceMode}
          canWriteProducts={canWriteProducts}
          canWriteFiles={canWriteFiles}
          grantedScopes={grantedScopes}
          isLiveShopify={isShopify}
          isEmbedded={isEmbedded}
          hasPrev={selectedIndex > 0}
          hasNext={selectedIndex >= 0 && selectedIndex < filteredProducts.length - 1}
          onPrev={() => {
            if (selectedIndex > 0) handleSelectProduct(filteredProducts[selectedIndex - 1].id);
          }}
          onNext={() => {
            if (selectedIndex >= 0 && selectedIndex < filteredProducts.length - 1) {
              handleSelectProduct(filteredProducts[selectedIndex + 1].id);
            }
          }}
          onClose={() => setSelectedId(null)}
          onProductSaved={handleProductSaved}
          onNotify={notify}
        />
      )}

      <ConnectStoreModal
        open={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        sourceMode={sourceMode}
        storeDomain={store.domain}
        onRetryApi={() => loadAudit({ refresh: true })}
      />

      <FixAllModal
        open={fixAllModalOpen}
        onClose={() => setFixAllModalOpen(false)}
        products={products}
        sourceMode={sourceMode}
        canWriteProducts={canWriteProducts}
        canWriteFiles={canWriteFiles}
        onBulkSaved={handleBulkSaved}
      />

      {toastMsg && (
        <Toast content={toastMsg} onDismiss={() => setToastMsg('')} duration={2600} />
      )}
    </Frame>
  );
}
