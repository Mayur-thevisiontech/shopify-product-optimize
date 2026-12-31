import React from 'react';

export function KpiSummary({ summary, activeStatus, activeIssue, onFilterStatus, onFilterIssue }) {
  const total = summary.totalProducts || 0;
  const passCount = summary.statusCounts.pass || 0;
  const warnCount = summary.statusCounts.warning || 0;
  const failCount = summary.statusCounts.fail || 0;

  const passPct = total ? (passCount / total) * 100 : 0;
  const warnPct = total ? (warnCount / total) * 100 : 0;
  const failPct = total ? (failCount / total) * 100 : 0;

  return (
    <section className="kpi-sheet" aria-label="Catalog SEO summary metrics">
      <div className="kpi-grid">
        <div className="kpi-cell is-static">
          <span className="kpi-label">
            <span className="kpi-dot neutral" aria-hidden="true" />
            Avg SEO score
          </span>
          <span className="kpi-value-row">
            <span className="kpi-value tabular">{summary.averageScore}</span>
            <span className="kpi-unit">/ 100</span>
          </span>
          <span className="kpi-hint tabular">{total} products audited</span>
        </div>

        <button
          type="button"
          className={`kpi-cell ${activeStatus === 'pass' ? 'is-active' : ''}`}
          onClick={() => onFilterStatus(activeStatus === 'pass' ? 'all' : 'pass')}
          aria-pressed={activeStatus === 'pass'}
        >
          <span className="kpi-label">
            <span className="kpi-dot pass" aria-hidden="true" />
            Passing
          </span>
          <span className="kpi-value-row">
            <span className="kpi-value tabular">{passCount}</span>
            <span className="kpi-unit tabular">({Math.round(passPct)}%)</span>
          </span>
          <span className="kpi-hint">All 3 checks clean</span>
        </button>

        <button
          type="button"
          className={`kpi-cell ${activeStatus === 'warning' ? 'is-active' : ''}`}
          onClick={() => onFilterStatus(activeStatus === 'warning' ? 'all' : 'warning')}
          aria-pressed={activeStatus === 'warning'}
        >
          <span className="kpi-label">
            <span className="kpi-dot warn" aria-hidden="true" />
            Warnings
          </span>
          <span className="kpi-value-row">
            <span className="kpi-value tabular">{warnCount}</span>
            <span className="kpi-unit tabular">({Math.round(warnPct)}%)</span>
          </span>
          <span className="kpi-hint">Needs polish</span>
        </button>

        <button
          type="button"
          className={`kpi-cell ${activeStatus === 'fail' ? 'is-active' : ''}`}
          onClick={() => onFilterStatus(activeStatus === 'fail' ? 'all' : 'fail')}
          aria-pressed={activeStatus === 'fail'}
        >
          <span className="kpi-label">
            <span className="kpi-dot fail" aria-hidden="true" />
            Failing
          </span>
          <span className="kpi-value-row">
            <span className="kpi-value tabular">{failCount}</span>
            <span className="kpi-unit tabular">({Math.round(failPct)}%)</span>
          </span>
          <span className="kpi-hint">Fix recommended</span>
        </button>

        <button
          type="button"
          className={`kpi-cell ${activeIssue === 'missing-alt' ? 'is-active' : ''}`}
          onClick={() => onFilterIssue(activeIssue === 'missing-alt' ? 'all' : 'missing-alt')}
          aria-pressed={activeIssue === 'missing-alt'}
        >
          <span className="kpi-label">
            <span className="kpi-dot fail" aria-hidden="true" />
            Missing alt tags
          </span>
          <span className="kpi-value-row">
            <span className="kpi-value tabular">{summary.imageStats.missingAlt}</span>
            <span className="kpi-unit tabular">of {summary.imageStats.totalImages} imgs</span>
          </span>
          <span className="kpi-hint tabular">{summary.altIssues} products affected</span>
        </button>
      </div>

      <div className="health-strip">
        <div className="health-bar-wrap">
          <span className="health-bar-label">Catalog health</span>
          <div
            className="health-bar"
            role="img"
            aria-label={`${passCount} passing, ${warnCount} warnings, ${failCount} failing`}
          >
            <div className="health-seg pass" style={{ width: `${passPct}%` }} />
            <div className="health-seg warn" style={{ width: `${warnPct}%` }} />
            <div className="health-seg fail" style={{ width: `${failPct}%` }} />
          </div>
        </div>

        <div className="check-breakdown" role="group" aria-label="Filter by check issue type">
          <button
            type="button"
            className={`breakdown-chip ${activeIssue === 'title' ? 'is-active' : ''}`}
            onClick={() => onFilterIssue(activeIssue === 'title' ? 'all' : 'title')}
          >
            <span>Title issues</span>
            <span className="breakdown-count tabular">{summary.titleIssues}</span>
          </button>
          <button
            type="button"
            className={`breakdown-chip ${activeIssue === 'description' ? 'is-active' : ''}`}
            onClick={() => onFilterIssue(activeIssue === 'description' ? 'all' : 'description')}
          >
            <span>Description issues</span>
            <span className="breakdown-count tabular">{summary.descriptionIssues}</span>
          </button>
          <button
            type="button"
            className={`breakdown-chip ${activeIssue === 'alt' ? 'is-active' : ''}`}
            onClick={() => onFilterIssue(activeIssue === 'alt' ? 'all' : 'alt')}
          >
            <span>Alt-tag issues</span>
            <span className="breakdown-count tabular">{summary.altIssues}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
