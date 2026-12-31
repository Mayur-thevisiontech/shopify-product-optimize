import React from 'react';
import {
  IconChevronRight,
  IconSearch,
  IconSort,
} from './Icons.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { SmartImage } from './SmartImage.jsx';
import {
  formatRelativeDate,
  getAltSummary,
  getDescriptionHealthLabel,
  getDescriptionSummary,
  getTitleSummary,
  statusCssClass,
} from '../utils/seoRules.js';

export function ProductTable({
  products,
  loading,
  selectedId,
  sortKey,
  sortDir,
  onSort,
  onSelectProduct,
  onResetFilters,
}) {
  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading product SEO audit">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div className="skeleton-row" key={idx}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="skeleton-box" style={{ width: 44, height: 44, borderRadius: 8 }} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="skeleton-box" style={{ height: 13, width: '72%' }} />
                <div className="skeleton-box" style={{ height: 10, width: '48%' }} />
              </div>
            </div>
            <div className="skeleton-box" style={{ height: 16, width: 72 }} />
            <div className="skeleton-box" style={{ height: 22, width: 96, borderRadius: 999 }} />
            <div className="skeleton-box" style={{ height: 22, width: 96, borderRadius: 999 }} />
            <div className="skeleton-box" style={{ height: 22, width: 88, borderRadius: 999 }} />
            <div className="skeleton-box" style={{ height: 14, width: 54, marginLeft: 'auto' }} />
          </div>
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-icon-wrap" aria-hidden="true">
          <IconSearch size={20} />
        </span>
        <h2 className="empty-title">No products match your current filters</h2>
        <p className="empty-desc">
          Try clearing your search term or switching back to all compatibility statuses to inspect the full catalog.
        </p>
        <div className="empty-actions">
          <button type="button" className="btn" onClick={onResetFilters}>
            Clear all filters
          </button>
        </div>
      </div>
    );
  }

  const renderSortHeader = (key, label) => {
    const isActive = sortKey === key;
    return (
      <button
        type="button"
        className={`sort-btn ${isActive ? 'is-active' : ''}`}
        onClick={() => onSort(key)}
      >
        <span>{label}</span>
        <IconSort direction={isActive ? sortDir : null} />
      </button>
    );
  };

  return (
    <>
      {/* Desktop Table */}
      <div className="table-scroll">
        <table className="seo-table">
          <thead>
            <tr>
              <th scope="col">{renderSortHeader('title', 'Product')}</th>
              <th scope="col">{renderSortHeader('score', 'SEO score')}</th>
              <th scope="col">{renderSortHeader('titleCheck', 'Title check')}</th>
              <th scope="col">{renderSortHeader('description', 'Description health')}</th>
              <th scope="col">{renderSortHeader('alt', 'Image alt tags')}</th>
              <th scope="col">{renderSortHeader('updatedAt', 'Updated')}</th>
              <th scope="col" style={{ textAlign: 'right' }}>
                <span className="sr-only">Inspect</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => {
              const isSelected = selectedId === product.id;
              const scoreClass = statusCssClass(product.status);
              const titleCheck = product.checks.title;
              const descCheck = product.checks.description;
              const imgCheck = product.checks.images;
              const firstImg = imgCheck.items[0];

              return (
                <tr
                  key={product.id}
                  className={`seo-row ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => onSelectProduct(product.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectProduct(product.id);
                    }
                  }}
                  tabIndex={0}
                  aria-selected={isSelected}
                >
                  <td>
                    <div className="product-cell">
                      <div className="product-thumb">
                        <SmartImage
                          url={product.featuredImageUrl || firstImg?.url}
                          alt={firstImg?.altText || product.title}
                          artVariant={product.artVariant}
                          angle={0}
                        />
                      </div>
                      <div className="product-info">
                        <div className="product-title-text" title={product.title}>
                          {product.title}
                        </div>
                        <div className="product-meta-line">
                          {product.vendor}
                          {product.productType ? ` · ${product.productType}` : ''}
                          {product.productStatus === 'DRAFT' ? ' · Draft' : ''}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td>
                    <div className="score-cell">
                      <span className="score-number tabular">{product.score}</span>
                      <div className="score-track" aria-hidden="true">
                        <div
                          className={`score-fill ${scoreClass}`}
                          style={{ width: `${product.score}%` }}
                        />
                      </div>
                    </div>
                  </td>

                  <td>
                    <div className="check-cell-stack">
                      <StatusBadge status={titleCheck.status} />
                      <span className="check-subtext tabular" title={titleCheck.reason}>
                        {getTitleSummary(titleCheck)}
                      </span>
                    </div>
                  </td>

                  <td>
                    <div className="check-cell-stack">
                      <StatusBadge
                        status={descCheck.status}
                        label={getDescriptionHealthLabel(descCheck)}
                      />
                      <span className="check-subtext tabular" title={descCheck.reason}>
                        {getDescriptionSummary(descCheck)}
                      </span>
                    </div>
                  </td>

                  <td>
                    <div className="alt-coverage-wrap">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <StatusBadge
                          status={imgCheck.status}
                          label={`${imgCheck.coveragePercent}%`}
                        />
                        <div className="alt-dots" aria-hidden="true">
                          {imgCheck.items.slice(0, 5).map((img) => (
                            <span
                              key={img.id}
                              className={`alt-dot ${statusCssClass(img.status)}`}
                              title={`${img.filename}: ${img.hasAlt ? 'Has alt text' : 'Missing alt text'}`}
                            />
                          ))}
                        </div>
                      </div>
                      <span className="check-subtext tabular" title={imgCheck.reason}>
                        {getAltSummary(imgCheck)}
                      </span>
                    </div>
                  </td>

                  <td style={{ color: 'var(--color-ink-muted)', fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>
                    <span className="tabular">{formatRelativeDate(product.updatedAt)}</span>
                  </td>

                  <td className="row-action-cell">
                    <button
                      type="button"
                      className="row-inspect-link"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectProduct(product.id);
                      }}
                      aria-label={`Inspect ${product.title}`}
                    >
                      <span>Audit</span>
                      <IconChevronRight size={13} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="mobile-card-list" role="list" aria-label="Product SEO audit list">
        {products.map((product) => {
          const isSelected = selectedId === product.id;
          const titleCheck = product.checks.title;
          const descCheck = product.checks.description;
          const imgCheck = product.checks.images;
          const firstImg = imgCheck.items[0];

          return (
            <button
              key={product.id}
              type="button"
              role="listitem"
              className={`mobile-product-card ${isSelected ? 'is-selected' : ''}`}
              onClick={() => onSelectProduct(product.id)}
            >
              <div className="mobile-card-top">
                <div className="product-thumb">
                  <SmartImage
                    url={product.featuredImageUrl || firstImg?.url}
                    alt={firstImg?.altText || product.title}
                    artVariant={product.artVariant}
                    angle={0}
                  />
                </div>
                <div className="product-info" style={{ flex: 1 }}>
                  <div className="product-title-text">{product.title}</div>
                  <div className="product-meta-line">
                    {product.vendor}
                    {product.sku ? ` · ${product.sku}` : ''}
                  </div>
                </div>
                <div className="mobile-card-score">
                  <div className="mobile-card-score-val tabular">{product.score}</div>
                  <div className="mobile-card-score-lbl">Score</div>
                </div>
              </div>

              <div className="mobile-checks-grid">
                <div className="mobile-check-item">
                  <span className="mobile-check-label">Title</span>
                  <StatusBadge status={titleCheck.status} hideIcon />
                  <span className="mobile-check-detail tabular">{titleCheck.length} chars</span>
                </div>

                <div className="mobile-check-item">
                  <span className="mobile-check-label">Description</span>
                  <StatusBadge
                    status={descCheck.status}
                    label={descCheck.status === 'pass' ? 'Healthy' : descCheck.status === 'warning' ? 'Polish' : 'Fail'}
                    hideIcon
                  />
                  <span className="mobile-check-detail tabular">{descCheck.wordCount} words</span>
                </div>

                <div className="mobile-check-item">
                  <span className="mobile-check-label">Alt tags</span>
                  <StatusBadge
                    status={imgCheck.status}
                    label={`${imgCheck.presentCount}/${imgCheck.totalCount}`}
                    hideIcon
                  />
                  <span className="mobile-check-detail tabular">
                    {imgCheck.missingCount > 0 ? `${imgCheck.missingCount} missing` : 'Complete'}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
