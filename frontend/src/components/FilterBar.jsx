import React from 'react';
import { IconImage, IconSearch, IconX } from './Icons.jsx';

const ISSUE_LABELS = {
  title: 'Title issues',
  description: 'Description issues',
  alt: 'Alt-tag issues (missing or weak)',
  'missing-alt': 'Missing alt tags only',
};

const STATUS_LABELS = {
  pass: 'Passing',
  warning: 'Warnings',
  fail: 'Failing',
};

export function FilterBar({
  summary,
  statusFilter,
  onStatusChange,
  searchQuery,
  onSearchChange,
  issueFilter,
  onIssueChange,
  vendorFilter,
  onVendorChange,
  vendors,
  sortKey,
  sortDir,
  onSortSelect,
  resultCount,
  totalCount,
  onResetFilters,
}) {
  const hasActiveFilters =
    statusFilter !== 'all' ||
    issueFilter !== 'all' ||
    vendorFilter !== 'all' ||
    searchQuery.trim().length > 0;

  return (
    <>
      <div className="filter-header">
        <div className="status-tabs" role="tablist" aria-label="Filter by SEO compatibility status">
          {[
            { id: 'all', label: 'All', count: summary.totalProducts },
            { id: 'fail', label: 'Failing', count: summary.statusCounts.fail },
            { id: 'warning', label: 'Warnings', count: summary.statusCounts.warning },
            { id: 'pass', label: 'Passing', count: summary.statusCounts.pass },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              className={`status-tab ${statusFilter === tab.id ? 'is-active' : ''}`}
              onClick={() => onStatusChange(tab.id)}
            >
              <span>{tab.label}</span>
              <span className="tab-count tabular">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="results-summary tabular" aria-live="polite">
          Showing {resultCount} of {totalCount} products
        </div>
      </div>

      <div className="filter-controls">
        <div className="search-wrap">
          <span className="search-icon" aria-hidden="true">
            <IconSearch size={15} />
          </span>
          <input
            type="search"
            className="search-input"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by product title, handle, SKU, or issue..."
            aria-label="Search products"
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
            >
              <IconX size={13} />
            </button>
          )}
        </div>

        <select
          className="select-control"
          value={issueFilter}
          onChange={(e) => onIssueChange(e.target.value)}
          aria-label="Filter by issue type"
        >
          <option value="all">All issue types</option>
          <option value="title">Title issues</option>
          <option value="description">Description issues</option>
          <option value="alt">All alt-tag issues</option>
          <option value="missing-alt">Missing alt tags only</option>
        </select>

        <select
          className="select-control"
          value={vendorFilter}
          onChange={(e) => onVendorChange(e.target.value)}
          aria-label="Filter by vendor"
        >
          <option value="all">All vendors</option>
          {vendors.map((vendor) => (
            <option key={vendor} value={vendor}>
              {vendor}
            </option>
          ))}
        </select>

        <button
          type="button"
          className={`toggle-chip ${issueFilter === 'missing-alt' ? 'is-active' : ''}`}
          aria-pressed={issueFilter === 'missing-alt'}
          onClick={() => onIssueChange(issueFilter === 'missing-alt' ? 'all' : 'missing-alt')}
        >
          <IconImage size={14} />
          <span>Missing alt</span>
        </button>

        <div className="mobile-sort-wrap">
          <select
            className="select-control"
            value={`${sortKey}:${sortDir}`}
            onChange={(e) => onSortSelect(e.target.value)}
            aria-label="Sort products"
          >
            <option value="score:asc">Score: Low to high</option>
            <option value="score:desc">Score: High to low</option>
            <option value="title:asc">Title: A–Z</option>
            <option value="title:desc">Title: Z–A</option>
            <option value="alt:asc">Alt coverage: Lowest</option>
            <option value="updatedAt:desc">Recently updated</option>
          </select>
        </div>
      </div>

      {hasActiveFilters && (
        <div className="active-filters" aria-label="Active filters">
          {statusFilter !== 'all' && (
            <span className="active-filter-pill">
              Status: {STATUS_LABELS[statusFilter] || statusFilter}
              <button
                type="button"
                className="active-filter-remove"
                aria-label="Remove status filter"
                onClick={() => onStatusChange('all')}
              >
                <IconX size={11} />
              </button>
            </span>
          )}
          {issueFilter !== 'all' && (
            <span className="active-filter-pill">
              {ISSUE_LABELS[issueFilter] || issueFilter}
              <button
                type="button"
                className="active-filter-remove"
                aria-label="Remove issue filter"
                onClick={() => onIssueChange('all')}
              >
                <IconX size={11} />
              </button>
            </span>
          )}
          {vendorFilter !== 'all' && (
            <span className="active-filter-pill">
              Vendor: {vendorFilter}
              <button
                type="button"
                className="active-filter-remove"
                aria-label="Remove vendor filter"
                onClick={() => onVendorChange('all')}
              >
                <IconX size={11} />
              </button>
            </span>
          )}
          {searchQuery.trim() && (
            <span className="active-filter-pill">
              Search: &ldquo;{searchQuery.trim()}&rdquo;
              <button
                type="button"
                className="active-filter-remove"
                aria-label="Remove search filter"
                onClick={() => onSearchChange('')}
              >
                <IconX size={11} />
              </button>
            </span>
          )}
          <button type="button" className="btn btn-sm btn-ghost" onClick={onResetFilters}>
            Clear all
          </button>
        </div>
      )}
    </>
  );
}
