import type { Insight, Issue, SubIssuesPayload } from '../types'
import {
  authorPareto,
  computeKpis,
  domainStats,
  groupStats,
  monthlyFlow,
  tierStats,
  yearCohorts,
  typeStats,
} from './analytics'
import { formatDays, formatNumber, formatPct } from './format'
import { median, spearman } from './stats'

function resolutionOf(rows: Issue[]): number[] {
  return rows
    .filter((row) => row.state === 'closed' && row.days_to_close != null)
    .map((row) => row.days_to_close!)
}

export function generateInsights(rows: Issue[], snapshot: string, subissues?: SubIssuesPayload): Insight[] {
  const insights: Insight[] = []
  const kpis = computeKpis(rows)
  const overallResolution = resolutionOf(rows)
  const overallMedian = median(overallResolution)
  const n = rows.length

  if (n < 30) {
    return [
      {
        id: 'sample-too-small',
        category: 'Data limitation',
        title: 'The selected population is too small for reliable inference',
        finding: `Only ${formatNumber(n)} issues match the active filters.`,
        evidence: [`n = ${formatNumber(n)}`, 'Minimum threshold for generated findings: 30 issues'],
        scope: 'Current filtered population',
        interpretation:
          'Percentages, medians, and correlations from very small samples are unstable and can be dominated by a handful of records.',
        recommendation:
          'Broaden the date range or remove one or more filters before using these observations for decisions.',
        limitation: 'No statistical finding is generated below the sample-size threshold.',
        confidence: 'low',
        tone: 'neutral',
      },
    ]
  }

  if (kpis.medianResolution != null && kpis.meanResolution != null && overallResolution.length >= 50) {
    const ratio = kpis.meanResolution / Math.max(1e-9, kpis.medianResolution)
    if (ratio >= 2) {
      insights.push({
        id: 'resolution-skew',
        category: 'Resolution time',
        title: 'Resolution time is heavily right-skewed',
        finding: `The mean resolution time is ${formatDays(kpis.meanResolution)}, more than ${ratio.toFixed(
          1,
        )}× the median of ${formatDays(kpis.medianResolution)}.`,
        evidence: [
          `Closed issues in scope: ${formatNumber(overallResolution.length)}`,
          `Median: ${formatDays(kpis.medianResolution)}`,
          `Mean: ${formatDays(kpis.meanResolution)}`,
          `90th percentile: ${formatDays(kpis.p90Resolution)}`,
        ],
        scope: 'Closed issues in the current filtered population',
        interpretation:
          'A small number of very long-running issues pull the average upward. The typical issue is resolved far faster than the mean suggests.',
        recommendation:
          'Report median resolution as the primary service-level indicator, monitor the tail separately, and avoid mean-only targets.',
        limitation: 'Open issues have no observed resolution time, so the distribution is conditional on closure.',
        confidence: 'high',
        tone: 'neutral',
        metric: 'Median resolution',
        value: formatDays(kpis.medianResolution),
      })
    }
  }

  const types = typeStats(rows).filter((group) => group.n >= 30 && group.medianResolution != null)
  if (types.length >= 3) {
    const slowest = [...types].sort((a, b) => (b.medianResolution ?? 0) - (a.medianResolution ?? 0))[0]
    const comparison = overallMedian != null ? (slowest.medianResolution ?? 0) / Math.max(1e-9, overallMedian) : null
    if (comparison != null && comparison >= 1.5) {
      insights.push({
        id: 'slowest-type',
        category: 'Issue type',
        title: `${slowest.label} issues have the longest typical resolution time`,
        finding: `${slowest.label} issues have a median resolution of ${formatDays(
          slowest.medianResolution,
        )}, versus ${formatDays(overallMedian)} across all closed issues in scope.`,
        evidence: [
          `${slowest.label}: n = ${formatNumber(slowest.n)}, median = ${formatDays(slowest.medianResolution)}`,
          `All closed issues: median = ${formatDays(overallMedian)}`,
          `Ratio: ${comparison.toFixed(2)}×`,
        ],
        scope: 'Closed issues with a non-missing type; groups with n ≥ 30',
        interpretation:
          'The difference is descriptive. Product type, scope, review requirements, and triage policy may all contribute; the data does not identify a cause.',
        recommendation:
          'Review the workflow for this issue type, especially definition-of-done and ownership, and compare a matched sample of issues over time.',
        limitation: 'Type is missing for roughly half of the dataset, so type-based comparisons are on a selected subset.',
        confidence: 'medium',
        tone: 'warning',
        metric: 'Median resolution',
        value: formatDays(slowest.medianResolution),
      })
    }
  }

  const tiers = tierStats(rows).filter((group) => group.medianResolution != null)
  const low = tiers.find((group) => group.key === 'low')
  const medium = tiers.find((group) => group.key === 'medium')
  const high = tiers.find((group) => group.key === 'high')
  const elevated = [medium, high].filter(
    (group): group is typeof medium & { medianResolution: number } =>
      group != null && group.n >= 20 && group.medianResolution != null,
  )
  if (low && low.n >= 30 && low.medianResolution != null) {
    const hardest = elevated.length
      ? elevated.reduce((best, group) =>
          (group.medianResolution ?? 0) > (best.medianResolution ?? 0) ? group : best,
        )
      : null
    if (hardest && (hardest.medianResolution ?? 0) > low.medianResolution * 1.5) {
      const closed = rows.filter((row) => row.state === 'closed' && row.days_to_close != null)
      const corr = spearman(
        closed.map((row) => row.complexity_score),
        closed.map((row) => row.days_to_close!),
      )
      insights.push({
        id: 'complexity-resolution',
        category: 'Complexity',
        title: 'Higher-complexity issues take materially longer to close',
        finding: `The ${hardest.key} complexity tier has a median resolution of ${formatDays(
          hardest.medianResolution,
        )}, compared with ${formatDays(low.medianResolution)} for low-complexity issues.`,
        evidence: [
          `Low: n = ${formatNumber(low.n)}, median = ${formatDays(low.medianResolution)}`,
          `${hardest.key}: n = ${formatNumber(hardest.n)}, median = ${formatDays(hardest.medianResolution)}`,
          corr ? `Spearman complexity vs. resolution: ρ = ${corr.rho.toFixed(2)} (n = ${formatNumber(corr.n)})` : 'Correlation unavailable',
        ],
        scope: 'Closed issues in the current filtered population',
        interpretation:
          'Complexity is associated with longer resolution, but the relationship is moderate and can be confounded by issue type, age, and triage policy.',
        recommendation:
          'Use complexity tiers for capacity planning and early escalation, not as an automatic promise of resolution time.',
        limitation:
          'The high-complexity tier is small in the full dataset (44 issues), so its estimate is sensitive to a few observations.',
        confidence: 'medium',
        tone: 'warning',
        metric: 'Complexity association',
        value: `ρ ${corr ? corr.rho.toFixed(2) : '—'}`,
      })
    }
  }

  const cross = rows.filter((row) => row.is_cross_domain)
  const single = rows.filter((row) => !row.is_cross_domain)
  if (cross.length >= 30 && single.length >= 30) {
    const crossMedian = median(resolutionOf(cross))
    const singleMedian = median(resolutionOf(single))
    if (crossMedian != null && singleMedian != null && crossMedian > singleMedian * 1.2) {
      insights.push({
        id: 'cross-domain',
        category: 'Domains',
        title: 'Cross-domain issues take longer and carry more complexity',
        finding: `Cross-domain issues have a median resolution of ${formatDays(
          crossMedian,
        )} versus ${formatDays(singleMedian)} for single-domain issues.`,
        evidence: [
          `Cross-domain: n = ${formatNumber(cross.length)}, median = ${formatDays(crossMedian)}`,
          `Single-domain: n = ${formatNumber(single.length)}, median = ${formatDays(singleMedian)}`,
          `Mean complexity: ${formatNumber(meanComplexity(cross), 1)} vs ${formatNumber(meanComplexity(single), 1)}`,
        ],
        scope: 'Closed issues in the current filtered population',
        interpretation:
          'Issues spanning multiple areas likely require more coordination and review. The association is descriptive; domain breadth may proxy for scope rather than cause delay.',
        recommendation:
          'Route cross-domain issues to a coordinating owner or working group and track them separately in throughput reviews.',
        limitation: 'Cross-domain is derived from label/domain tokens and may reflect labeling practice as well as technical scope.',
        confidence: 'medium',
        tone: 'warning',
        metric: 'Cross-domain median',
        value: formatDays(crossMedian),
      })
    }
  }

  if (kpis.untypedPct != null && kpis.untypedPct > 0.2) {
    insights.push({
      id: 'untyped-coverage',
      category: 'Data quality',
      title: 'Type labels are missing for a large share of issues',
      finding: `${formatPct(kpis.untypedPct * 100)} of issues have no type label, which limits every type-based comparison.`,
      evidence: [
        `Untyped issues: ${formatNumber(rows.filter((row) => row.primary_type === 'Untyped').length)}`,
        `Total in scope: ${formatNumber(rows.length)}`,
        `Coverage of type field: ${formatPct(100 - kpis.untypedPct * 100)}`,
      ],
      scope: 'Current filtered population',
      interpretation:
        'Untyped is a missing-data bucket, not a substantive category. Differences between typed and untyped issues may reflect age, triage era, or repository migration.',
      recommendation:
        'Treat type-mix dashboards as coverage-limited and add a label-completion check to triage. Do not interpret Untyped as a homogeneous group.',
      limitation: 'Missingness is structural and may not be random.',
      confidence: 'high',
      tone: 'warning',
      metric: 'Type coverage',
      value: formatPct(100 - kpis.untypedPct * 100),
    })
  }

  if (kpis.priorityCoverage != null && kpis.priorityCoverage < 0.2) {
    insights.push({
      id: 'priority-coverage',
      category: 'Data quality',
      title: 'Priority is available for only a small minority of issues',
      finding: `Only ${formatPct(kpis.priorityCoverage * 100)} of issues carry a priority label.`,
      evidence: [
        `Prioritized issues: ${formatNumber(rows.filter((row) => row.primary_priority !== 'No priority').length)}`,
        `Total in scope: ${formatNumber(rows.length)}`,
      ],
      scope: 'Current filtered population',
      interpretation:
        'Priority-based comparisons describe a selected subset that may differ systematically from unprioritized issues.',
      recommendation:
        'Use priority analysis for the prioritized subset only, and avoid extrapolating priority mix or resolution performance to the whole backlog.',
      limitation: '93.4% of the full dataset has no priority label.',
      confidence: 'high',
      tone: 'warning',
      metric: 'Priority coverage',
      value: formatPct(kpis.priorityCoverage * 100),
    })
  }

  const cohorts = yearCohorts(rows)
  if (cohorts.length >= 3) {
    const latest = cohorts[cohorts.length - 1]
    const previous = cohorts[cohorts.length - 2]
    if (
      latest.openShare != null &&
      previous.openShare != null &&
      latest.openShare > previous.openShare * 1.5 &&
      latest.open > 30
    ) {
      insights.push({
        id: 'recent-open-share',
        category: 'Temporal',
        title: `A large share of ${latest.year} issues remains open`,
        finding: `${formatPct(latest.openShare * 100)} of issues created in ${latest.year} are still open, compared with ${formatPct(
          previous.openShare * 100,
        )} in ${previous.year}.`,
        evidence: [
          `${latest.year}: ${formatNumber(latest.open)} open of ${formatNumber(latest.n)} created`,
          `${previous.year}: ${formatNumber(previous.open)} open of ${formatNumber(previous.n)} created`,
          `Snapshot date: ${snapshot}`,
        ],
        scope: `Issues created in ${previous.year}–${latest.year}`,
        interpretation:
          'Recent cohorts have had less time to close, so this is partly right-censoring rather than proof of deteriorating performance. It still identifies a population that needs active backlog management.',
        recommendation:
          'Monitor age distribution and open WIP for recent cohorts; compare closure within a fixed window (for example, 90 days) instead of raw open share.',
        limitation: `${latest.year} is partial, through ${snapshot}.`,
        confidence: 'medium',
        tone: 'warning',
        metric: `${latest.year} open share`,
        value: formatPct(latest.openShare * 100),
      })
    }
  }

  if (kpis.medianOpenAge != null && kpis.medianOpenAge > 180) {
    insights.push({
      id: 'open-age',
      category: 'Backlog',
      title: 'The median open issue is already old',
      finding: `Among currently open issues, the median age is ${formatDays(kpis.medianOpenAge)}.`,
      evidence: [
        `Open issues in scope: ${formatNumber(kpis.open)}`,
        `Median open age: ${formatDays(kpis.medianOpenAge)}`,
        `Snapshot: ${snapshot}`,
      ],
      scope: 'Currently open issues in the current filtered population',
      interpretation:
        'A high median open age suggests that the open population is dominated by older work rather than newly created items. This is a backlog-age signal, not a closure-rate signal.',
      recommendation:
        'Segment open issues into recent vs. aged work, set age-based review triggers, and explicitly decide whether aged items should be closed, split, or resourced.',
      limitation: 'Age is measured from creation to the snapshot and does not capture recent activity or reopening.',
      confidence: 'high',
      tone: 'warning',
      metric: 'Median open age',
      value: formatDays(kpis.medianOpenAge),
    })
  }

  const pareto = authorPareto(rows)
  if (pareto.top1 > 0.3 && n >= 100) {
    insights.push({
      id: 'author-concentration',
      category: 'Contributors',
      title: 'Issue creation is concentrated among a small group of authors',
      finding: `The top 1% of authors account for ${formatPct(pareto.top1 * 100)} of issues; the top 10% account for ${formatPct(
        pareto.top10 * 100,
      )}.`,
      evidence: [
        `Unique authors: ${formatNumber(pareto.authors)}`,
        `Top 1% share: ${formatPct(pareto.top1 * 100)}`,
        `Top 10% share: ${formatPct(pareto.top10 * 100)}`,
        `Gini coefficient: ${pareto.gini.toFixed(2)}`,
      ],
      scope: 'Current filtered population',
      interpretation:
        'High concentration can create bus-factor and responsiveness risk, but issue volume is not a measure of contributor quality or output.',
      recommendation:
        'Review review/ownership coverage for high-volume authors and avoid using raw issue counts in performance evaluations.',
      limitation: 'Deleted or migrated accounts may appear as ghost identities; volume is not quality.',
      confidence: 'medium',
      tone: 'neutral',
      metric: 'Top 1% share',
      value: formatPct(pareto.top1 * 100),
    })
  }

  const parentRows = rows.filter((row) => row.has_sub_issues)
  if (parentRows.length >= 20 && kpis.subIssueCompletion != null && kpis.subIssueCompletion < 0.8) {
    insights.push({
      id: 'subissue-completion',
      category: 'Structure',
      title: 'Sub-issue completion trails parent closure',
      finding: `Parent issues in scope report ${formatPct(kpis.subIssueCompletion * 100)} of sub-issues completed.`,
      evidence: [
        `Parents: ${formatNumber(parentRows.length)}`,
        `Aggregate sub-issues: ${formatNumber(parentRows.reduce((sum, row) => sum + row.sub_issues_total, 0))}`,
        `Completed: ${formatNumber(parentRows.reduce((sum, row) => sum + row.sub_issues_completed, 0))}`,
      ],
      scope: 'Issues with sub-issues in the current filtered population',
      interpretation:
        'Parent completion and child completion are different measures. A parent can be closed while some children remain open or were descoped.',
      recommendation:
        'Review parents with incomplete children before declaring an epic complete, and make child completion part of the definition of done.',
      limitation:
        'Detailed child links are incomplete; the provided Data aggregates are authoritative for completion counts.',
      confidence: 'medium',
      tone: 'warning',
      metric: 'Sub-issue completion',
      value: formatPct(kpis.subIssueCompletion * 100),
    })
  }

  if (kpis.checklistCompletion != null && kpis.checklistIssues >= 20 && kpis.checklistCompletion < 0.6) {
    insights.push({
      id: 'checklist-completion',
      category: 'Structure',
      title: 'Checklist items are less than half complete',
      finding: `Across ${formatNumber(kpis.checklistIssues)} issues with checklists, ${formatPct(
        kpis.checklistCompletion * 100,
      )} of items are checked.`,
      evidence: [
        `Issues with checklists: ${formatNumber(kpis.checklistIssues)}`,
        `Completion rate: ${formatPct(kpis.checklistCompletion * 100)}`,
      ],
      scope: 'Current filtered population',
      interpretation:
        'Checklists are often used for multi-step work and migrations. Low completion may indicate abandoned plans, partial migration, or stale tracking rather than active work.',
      recommendation:
        'Audit high-item-count checklists and close or archive plans that are no longer active to keep completion metrics meaningful.',
      limitation: 'Checklist parsing reflects Markdown task-list syntax only.',
      confidence: 'medium',
      tone: 'neutral',
      metric: 'Checklist completion',
      value: formatPct(kpis.checklistCompletion * 100),
    })
  }

  const domains = domainStats(rows).filter((group) => group.n >= 30 && group.medianResolution != null)
  if (domains.length >= 4) {
    const slowest = [...domains].sort((a, b) => (b.medianResolution ?? 0) - (a.medianResolution ?? 0))[0]
    if (overallMedian != null && (slowest.medianResolution ?? 0) > overallMedian * 1.3) {
      insights.push({
        id: 'domain-slowest',
        category: 'Domains',
        title: `${slowest.label} issues have an elevated resolution time`,
        finding: `${slowest.label} has a median resolution of ${formatDays(
          slowest.medianResolution,
        )} across ${formatNumber(slowest.n)} issues, versus ${formatDays(overallMedian)} overall.`,
        evidence: [
          `${slowest.label}: n = ${formatNumber(slowest.n)}, median = ${formatDays(slowest.medianResolution)}`,
          `Overall median: ${formatDays(overallMedian)}`,
          `Closure rate in domain: ${formatPct((slowest.closureRate ?? 0) * 100)}`,
        ],
        scope: 'Closed issues with a normalized domain; domains with n ≥ 30',
        interpretation:
          'Domain labels are multi-valued, so an issue can contribute to several domains. The difference may reflect coordination load, review requirements, or domain-specific backlog policy.',
        recommendation:
          'Inspect the slowest domain’s open WIP and handoff points; compare resolution within complexity tiers before changing policy.',
        limitation: 'Normalized domains cover 90.7% of the full dataset; Unclassified issues are excluded from this comparison.',
        confidence: 'medium',
        tone: 'warning',
        metric: `${slowest.label} median`,
        value: formatDays(slowest.medianResolution),
      })
    }
  }

  const flow = monthlyFlow(rows, snapshot)
  if (flow.length >= 6) {
    const recent = flow.slice(-3)
    const prior = flow.slice(-6, -3)
    const recentAvg = recent.reduce((sum, point) => sum + point.created, 0) / Math.max(1, recent.length)
    const priorAvg = prior.reduce((sum, point) => sum + point.created, 0) / Math.max(1, prior.length)
    if (priorAvg > 20 && recentAvg > priorAvg * 1.25) {
      insights.push({
        id: 'creation-acceleration',
        category: 'Temporal',
        title: 'Recent issue creation is above the preceding quarter',
        finding: `The last three months average ${formatNumber(recentAvg, 1)} created issues per month, versus ${formatNumber(
          priorAvg,
          1,
        )} in the preceding three months.`,
        evidence: [
          `Recent 3-month average: ${formatNumber(recentAvg, 1)}`,
          `Prior 3-month average: ${formatNumber(priorAvg, 1)}`,
          `Change: ${formatPct(((recentAvg - priorAvg) / Math.max(1e-9, priorAvg)) * 100)}`,
        ],
        scope: 'Monthly creation counts in the current filtered population',
        interpretation:
          'An increase in intake can be healthy (more engagement) or a warning (more defects). The direction depends on type mix and closure capacity.',
        recommendation:
          'Pair intake trends with closure capacity and type mix; do not treat issue volume alone as a negative signal.',
        limitation: 'The final month may be partial; recent months can be revised in future extracts.',
        confidence: 'medium',
        tone: 'neutral',
      })
    }
  }

  const group = groupStats(rows, (row) => (row.n_labels === 0 ? 'No labels' : row.n_labels <= 2 ? '1–2 labels' : row.n_labels <= 5 ? '3–5 labels' : '6+ labels'))
  const labelGroup = group.find((item) => item.key === '6+ labels')
  const noLabelGroup = group.find((item) => item.key === 'No labels')
  if (labelGroup?.medianResolution != null && noLabelGroup?.medianResolution != null && labelGroup.n >= 30) {
    const ratio = labelGroup.medianResolution / Math.max(1e-9, noLabelGroup.medianResolution)
    if (ratio > 2) {
      insights.push({
        id: 'label-count',
        category: 'Classification',
        title: 'Label-rich issues take much longer to close',
        finding: `Issues with 6+ labels have a median resolution of ${formatDays(
          labelGroup.medianResolution,
        )}, compared with ${formatDays(noLabelGroup.medianResolution)} for unlabeled issues.`,
        evidence: [
          `6+ labels: n = ${formatNumber(labelGroup.n)}, median = ${formatDays(labelGroup.medianResolution)}`,
          `No labels: n = ${formatNumber(noLabelGroup.n)}, median = ${formatDays(noLabelGroup.medianResolution)}`,
          `Ratio: ${ratio.toFixed(2)}×`,
        ],
        scope: 'Closed issues in the current filtered population',
        interpretation:
          'Labels accumulate during triage and can be a proxy for issue age and scope. This is a correlation, not evidence that labels cause delay.',
        recommendation:
          'Use label count as a triage-completeness and coordination signal, and stratify by creation year before drawing performance conclusions.',
        limitation: 'Label counts are time-dependent and confounded with issue age.',
        confidence: 'low',
        tone: 'neutral',
        metric: '6+ labels vs none',
        value: `${ratio.toFixed(1)}×`,
      })
    }
  }

  if (subissues) {
    const summary = subissues.summary
    if (summary.stateMismatches > 0 || summary.linksMissingFromData > 0) {
      insights.push({
        id: 'links-quality',
        category: 'Data quality',
        title: 'The sub-issue links workbook is not fully consistent with the main dataset',
        finding: `${summary.stateMismatches} state mismatches and ${summary.linksMissingFromData} child links missing from the main dataset were found.`,
        evidence: [
          `Link rows: ${formatNumber(summary.linkRows)}`,
          `State mismatches: ${formatNumber(summary.stateMismatches)}`,
          `Missing from main data: ${formatNumber(summary.linksMissingFromData)}`,
          `Parents missing from links: ${formatNumber(summary.parentsMissingFromLinks)}`,
        ],
        scope: 'Sub-issue links workbook vs. main issue dataset',
        interpretation:
          'The links workbook appears to be a partial extraction that includes pull requests and may be based on a different snapshot. It should not override the main dataset aggregates.',
        recommendation:
          'Use Data.sub_issues_* as the authoritative completion source, and treat link-level state as a secondary detail with the inconsistency flagged.',
        limitation: 'Rows that are pull requests are not represented in the issues dataset.',
        confidence: 'high',
        tone: 'warning',
      })
    }
  }

  return insights
}

function meanComplexity(rows: Issue[]): number {
  const values = rows.map((row) => row.complexity_score).filter((value) => Number.isFinite(value))
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
}
