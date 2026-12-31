import React from 'react';
import { IconBrand } from './Icons.jsx';

export function TopBar({ store, sourceMode }) {
  const isShopify = sourceMode === 'shopify';
  const isBackendMock = sourceMode === 'backend-mock';

  const pillLabel = isShopify
    ? 'Live Shopify'
    : isBackendMock
    ? 'API Mock'
    : 'Demo mode';

  const pillClass = isShopify ? 'is-live' : 'is-demo';
  const pillTitle = isShopify
    ? 'Connected to live Shopify Admin GraphQL API via backend'
    : isBackendMock
    ? 'Connected to backend API running in mock mode (no live Shopify credentials)'
    : 'Showing local frontend demo catalog until backend API is running';

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-brand">
          <span className="brand-mark" aria-hidden="true">
            <IconBrand size={16} />
          </span>
          <span className="brand-name">Catalog SEO Check</span>
          <span className="store-divider" aria-hidden="true" />
          <span className="store-pill" title={store.domain}>
            <span className={`store-pill-dot ${isShopify ? '' : 'is-demo'}`} aria-hidden="true" />
            <span>{store.domain}</span>
          </span>
        </div>

        <div className="topbar-meta">
          <span className={`source-pill ${pillClass}`} title={pillTitle}>
            {pillLabel}
          </span>
        </div>
      </div>
    </header>
  );
}
