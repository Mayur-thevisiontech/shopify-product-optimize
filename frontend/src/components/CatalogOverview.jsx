import React from 'react';
import {
  Badge,
  BlockStack,
  Card,
  Divider,
  Icon,
  InlineStack,
  ProgressBar,
  Text,
} from '@shopify/polaris';
import {
  AlertTriangleIcon,
  ChevronRightIcon,
  ImageIcon,
  TextAlignLeftIcon,
  TextTitleIcon,
} from '@shopify/polaris-icons';

export function CatalogOverview({
  summary,
  products,
  activeStatus,
  activeIssue,
  onFilterStatus,
  onFilterIssue,
}) {
  const total = summary.totalProducts || 0;
  const passCount = summary.statusCounts.pass || 0;
  const warnCount = summary.statusCounts.warning || 0;
  const failCount = summary.statusCounts.fail || 0;

  const passPct = total ? Math.round((passCount / total) * 100) : 0;
  const warnPct = total ? Math.round((warnCount / total) * 100) : 0;
  const failPct = total ? Math.round((failCount / total) * 100) : 0;

  const overallTone =
    summary.averageScore >= 80 && failCount === 0
      ? 'success'
      : summary.averageScore >= 55
      ? 'attention'
      : 'critical';

  const overallLabel =
    overallTone === 'success'
      ? 'Healthy'
      : overallTone === 'attention'
      ? 'Needs attention'
      : 'Critical';

  const checkRows = [
    {
      id: 'title',
      label: 'Title compatibility',
      icon: TextTitleIcon,
      counts: summary.checkStatusCounts.title,
      issues: summary.titleIssues,
    },
    {
      id: 'description',
      label: 'Description health',
      icon: TextAlignLeftIcon,
      counts: summary.checkStatusCounts.description,
      issues: summary.descriptionIssues,
    },
    {
      id: 'alt',
      label: 'Image alt-tag coverage',
      icon: ImageIcon,
      counts: summary.checkStatusCounts.images,
      issues: summary.altIssues,
    },
  ];

  // Aggregate top priority issues across the catalog
  const issueMap = new Map();
  for (const product of products) {
    for (const issue of product.issues) {
      const existing = issueMap.get(issue.code) || {
        code: issue.code,
        category: issue.category,
        label: issue.label,
        severity: issue.severity,
        count: 0,
      };
      existing.count += 1;
      issueMap.set(issue.code, existing);
    }
  }
  const topIssues = Array.from(issueMap.values())
    .sort((a, b) => {
      const sevRank = { fail: 0, warning: 1, pass: 2 };
      return b.count - a.count || sevRank[a.severity] - sevRank[b.severity];
    })
    .slice(0, 4);

  const imgCoverage = summary.imageStats.coveragePercent || 0;
  const imgBarTone = imgCoverage >= 90 ? 'success' : imgCoverage >= 60 ? 'highlight' : 'critical';

  return (
    <div className="seo-overview-grid">
      {/* Left: Catalog Health Scoreboard + 3 Check Progress Rows */}
      <Card>
        <BlockStack gap="400">
          <InlineStack align="space-between" blockAlign="start" wrap gap="200">
            <BlockStack gap="100">
              <Text as="h2" variant="headingSm" tone="subdued">
                Catalog SEO Score
              </Text>
              <InlineStack gap="200" blockAlign="baseline">
                <Text as="p" variant="heading2xl" numeric>
                  {summary.averageScore}
                </Text>
                <Text as="span" variant="bodyMd" tone="subdued">
                  / 100 across {total} products
                </Text>
              </InlineStack>
            </BlockStack>
            <Badge tone={overallTone}>{overallLabel}</Badge>
          </InlineStack>

          <BlockStack gap="200">
            <div
              className="seo-health-bar"
              role="img"
              aria-label={`${passCount} passing, ${warnCount} warnings, ${failCount} failing`}
            >
              <div className="seo-health-seg pass" style={{ width: `${total ? (passCount / total) * 100 : 0}%` }} />
              <div className="seo-health-seg warning" style={{ width: `${total ? (warnCount / total) * 100 : 0}%` }} />
              <div className="seo-health-seg fail" style={{ width: `${total ? (failCount / total) * 100 : 0}%` }} />
            </div>

            <InlineStack gap="200" wrap>
              <button
                type="button"
                className={`seo-legend-btn ${activeStatus === 'pass' ? 'is-active' : ''}`}
                onClick={() => onFilterStatus(activeStatus === 'pass' ? 'all' : 'pass')}
              >
                <span className="seo-dot pass" aria-hidden="true" />
                <span className="tabular">
                  <strong>{passCount}</strong> Passing ({passPct}%)
                </span>
              </button>
              <button
                type="button"
                className={`seo-legend-btn ${activeStatus === 'warning' ? 'is-active' : ''}`}
                onClick={() => onFilterStatus(activeStatus === 'warning' ? 'all' : 'warning')}
              >
                <span className="seo-dot warning" aria-hidden="true" />
                <span className="tabular">
                  <strong>{warnCount}</strong> Warnings ({warnPct}%)
                </span>
              </button>
              <button
                type="button"
                className={`seo-legend-btn ${activeStatus === 'fail' ? 'is-active' : ''}`}
                onClick={() => onFilterStatus(activeStatus === 'fail' ? 'all' : 'fail')}
              >
                <span className="seo-dot fail" aria-hidden="true" />
                <span className="tabular">
                  <strong>{failCount}</strong> Failing ({failPct}%)
                </span>
              </button>
            </InlineStack>
          </BlockStack>

          <Divider />

          <BlockStack gap="200">
            <Text as="h3" variant="headingXs" tone="subdued">
              Compatibility checks (click to filter)
            </Text>
            {checkRows.map((row) => {
              const rowPassPct = total ? Math.round((row.counts.pass / total) * 100) : 0;
              const isActive = activeIssue === row.id;
              const barTone =
                row.counts.fail > 0 ? 'critical' : row.counts.warning > 0 ? 'highlight' : 'success';

              return (
                <button
                  key={row.id}
                  type="button"
                  className={`seo-check-row ${isActive ? 'is-active' : ''}`}
                  onClick={() => onFilterIssue(isActive ? 'all' : row.id)}
                >
                  <InlineStack align="space-between" blockAlign="center" gap="200">
                    <InlineStack gap="200" blockAlign="center">
                      <Icon source={row.icon} tone="base" />
                      <Text as="span" variant="bodyMd" fontWeight="medium">
                        {row.label}
                      </Text>
                    </InlineStack>
                    <InlineStack gap="150" blockAlign="center">
                      <Text as="span" variant="bodySm" tone="subdued" numeric>
                        {row.counts.pass}/{total} pass
                      </Text>
                      {row.issues > 0 ? (
                        <Badge tone={row.counts.fail > 0 ? 'critical' : 'attention'}>
                          {`${row.issues} ${row.issues === 1 ? 'issue' : 'issues'}`}
                        </Badge>
                      ) : (
                        <Badge tone="success">All clean</Badge>
                      )}
                    </InlineStack>
                  </InlineStack>
                  <ProgressBar progress={rowPassPct} size="small" tone={barTone} />
                </button>
              );
            })}
          </BlockStack>
        </BlockStack>
      </Card>

      {/* Right: Image Alt Coverage + Priority Fixes Queue */}
      <Card>
        <BlockStack gap="400">
          <BlockStack gap="200">
            <InlineStack align="space-between" blockAlign="start" gap="200">
              <BlockStack gap="100">
                <Text as="h2" variant="headingSm" tone="subdued">
                  Image Alt-Tag Coverage
                </Text>
                <InlineStack gap="200" blockAlign="baseline">
                  <Text as="p" variant="heading2xl" numeric>
                    {imgCoverage}%
                  </Text>
                  <Text as="span" variant="bodySm" tone="subdued" numeric>
                    {summary.imageStats.withAlt} of {summary.imageStats.totalImages} images tagged
                  </Text>
                </InlineStack>
              </BlockStack>
              <Badge tone={summary.imageStats.missingAlt > 0 ? 'critical' : 'success'}>
                {summary.imageStats.missingAlt > 0
                  ? `${summary.imageStats.missingAlt} missing`
                  : '100% tagged'}
              </Badge>
            </InlineStack>
            <ProgressBar progress={imgCoverage} size="small" tone={imgBarTone} />
          </BlockStack>

          <Divider />

          <BlockStack gap="200">
            <InlineStack align="space-between" blockAlign="center">
              <Text as="h3" variant="headingXs" tone="subdued">
                Top priority fixes
              </Text>
              {activeIssue !== 'all' && (
                <button
                  type="button"
                  className="seo-legend-btn"
                  onClick={() => onFilterIssue('all')}
                >
                  Show all
                </button>
              )}
            </InlineStack>

            {topIssues.length === 0 ? (
              <Text as="p" variant="bodySm" tone="subdued">
                Every product passes all title, description, and alt-tag checks.
              </Text>
            ) : (
              topIssues.map((issue) => {
                const filterKey =
                  issue.code === 'alt_missing_some' || issue.code === 'alt_missing_all'
                    ? 'missing-alt'
                    : issue.category === 'images'
                    ? 'alt'
                    : issue.category;
                const isActive = activeIssue === filterKey;

                return (
                  <button
                    key={issue.code}
                    type="button"
                    className={`seo-issue-row ${isActive ? 'is-active' : ''}`}
                    onClick={() => onFilterIssue(isActive ? 'all' : filterKey)}
                  >
                    <InlineStack gap="200" blockAlign="center" wrap={false}>
                      <Icon
                        source={AlertTriangleIcon}
                        tone={issue.severity === 'fail' ? 'critical' : 'caution'}
                      />
                      <BlockStack gap="050">
                        <Text as="span" variant="bodySm" fontWeight="medium">
                          {issue.label}
                        </Text>
                        <Text as="span" variant="bodyXs" tone="subdued" numeric>
                          {issue.count} {issue.count === 1 ? 'product' : 'products'} affected
                        </Text>
                      </BlockStack>
                    </InlineStack>
                    <Icon source={ChevronRightIcon} tone="subdued" />
                  </button>
                );
              })
            )}
          </BlockStack>
        </BlockStack>
      </Card>
    </div>
  );
}
