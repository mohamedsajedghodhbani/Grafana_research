import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { AlertTriangle, FlaskConical, GitCompareArrows, Sigma, Table2, TrendingUp } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Card, ChartCard, KpiCard, SampleWarning, SegmentedControl, StatRow } from '../components/ui'
import {
  AXIS_PROPS,
  BoxPlot,
  ChartTooltip,
  CorrelationHeatmap,
  GRID_PROPS,
  type BoxGroup,
} from '../components/charts/ChartKit'
import { computeKpis, domainStats, resolutionBoxByType, tierStats, typeStats } from '../lib/analytics'
import { PALETTE, colorFor, tierColor, typeColor } from '../lib/colors'
import { formatDays, formatNumber, formatPct, titleCase } from '../lib/format'
import {
  boxStats,
  correlationMatrix,
  finite,
  histogram,
  iqrOutliers,
  kruskalWallis,
  mannWhitney,
  median,
  multipleRegression,
  spearman,
  summarize,
  type CorrelationMethod,
} from '../lib/stats'
import { useApp } from '../state/app'

const CORRELATION_COLUMNS = [
  { key: 'days_to_close', label: 'Resolution' },
  { key: 'complexity_score', label: 'Complexity' },
  { key: 'n_labels', label: 'Labels' },
  { key: 'n_domains', label: 'Domains' },
  { key: 'body_words', label: 'Body words' },
  { key: 'comments', label: 'Comments' },
  { key: 'reactions_total', label: 'Reactions' },
  { key: 'n_issue_refs', label: 'Issue refs' },
  { key: 'sub_issues_total', label: 'Sub-issues' },
  { key: 'checklist_total', label: 'Checklist' },
  { key: 'n_urls', label: 'URLs' },
  { key: 'title_len', label: 'Title len' },
]

function formatP(p: number | null | undefined): string {
  if (p == null || !Number.isFinite(p)) return '—'
  if (p < 0.001) return '<0.001'
  return p.toFixed(3)
}

export function Advanced() {
  const { filtered, activeFilterCount } = useApp()
  const kpis = computeKpis(filtered)
  const [method, setMethod] = useState<CorrelationMethod>('spearman')
  const closed = useMemo(() => filtered.filter((row) => row.state === 'closed' && row.days_to_close != null), [filtered])
  const tiers = tierStats(filtered)
  const types = typeStats(filtered)
  const domains = domainStats(filtered)
  const boxes = resolutionBoxByType(filtered, 40)

  const correlationRows = useMemo(
    () =>
      closed.map((row) => {
        const record: Record<string, number | null> = {}
        for (const column of CORRELATION_COLUMNS) {
          const value = row[column.key as keyof typeof row]
          record[column.key] = typeof value === 'number' && Number.isFinite(value) ? value : value == null ? null : Number(value)
        }
        return record
      }),
    [closed],
  )

  const matrix = useMemo(() => correlationMatrix(correlationRows, CORRELATION_COLUMNS, method), [correlationRows, method])
  const matrixValues = useMemo(
    () =>
      CORRELATION_COLUMNS.map((row) =>
        CORRELATION_COLUMNS.map((column) => {
          const cell = matrix.cells.find((item) => item.x === row.key && item.y === column.key)
          return cell?.value ?? 0
        }),
      ),
    [matrix],
  )

  const regression = useMemo(() => {
    const rows = closed
      .filter((row) => row.body_words > 0)
      .slice(0, 12000)
    if (rows.length < 50) return null
    const result = multipleRegression(
      rows.map((row) => Math.log10(row.days_to_close! + 1)),
      [
        { name: 'Complexity score', values: rows.map((row) => row.complexity_score) },
        { name: 'Label count', values: rows.map((row) => row.n_labels) },
        { name: 'Domain count', values: rows.map((row) => row.n_domains) },
        { name: 'log10 body words', values: rows.map((row) => Math.log10(row.body_words + 1)) },
        { name: 'Comments', values: rows.map((row) => row.comments) },
        { name: 'Issue refs', values: rows.map((row) => row.n_issue_refs) },
      ],
    )
    if (!result) return null
    const sample = rows.filter((_, index) => index % Math.max(1, Math.ceil(rows.length / 900)) === 0)
    const scatter = sample.map((row) => {
      const logBody = Math.log10(row.body_words + 1)
      const predicted =
        result.coefficients[0].estimate +
        result.coefficients[1].estimate * row.complexity_score +
        result.coefficients[2].estimate * row.n_labels +
        result.coefficients[3].estimate * row.n_domains +
        result.coefficients[4].estimate * logBody +
        result.coefficients[5].estimate * row.comments +
        result.coefficients[6].estimate * row.n_issue_refs
      return {
        actual: row.days_to_close!,
        actualLog: Math.log10(row.days_to_close! + 1),
        predictedLog: predicted,
        predicted: Math.max(0, 10 ** predicted - 1),
        number: row.number,
        title: row.title,
      }
    })
    return { ...result, scatter, sampleN: rows.length }
  }, [closed])

  const tests = useMemo(() => {
    const results: Array<{ label: string; groups: number; n: number; h: number; df: number; p: number }> = []
    const tierGroups = ['low', 'medium', 'high'].map((tier) =>
      finite(closed.filter((row) => row.complexity_tier === tier).map((row) => row.days_to_close)),
    ).filter((group) => group.length > 5)
    const tierResult = kruskalWallis(tierGroups)
    if (tierResult) results.push({ label: 'Resolution differs across complexity tiers', groups: tierResult.groups, n: tierResult.n, h: tierResult.h, df: tierResult.df, p: tierResult.p })

    const typeGroups = types
      .filter((type) => type.n >= 50)
      .map((type) => finite(closed.filter((row) => row.primary_type === type.key).map((row) => row.days_to_close)))
      .filter((group) => group.length > 5)
    const typeResult = kruskalWallis(typeGroups)
    if (typeResult) results.push({ label: 'Resolution differs across issue types', groups: typeResult.groups, n: typeResult.n, h: typeResult.h, df: typeResult.df, p: typeResult.p })

    const domainGroups = domains
      .filter((domain) => domain.key !== 'Unclassified' && domain.n >= 50)
      .slice(0, 8)
      .map((domain) => finite(closed.filter((row) => (row.keyword_domains ?? '').split('|').includes(domain.key)).map((row) => row.days_to_close)))
      .filter((group) => group.length > 5)
    const domainResult = kruskalWallis(domainGroups)
    if (domainResult) results.push({ label: 'Resolution differs across top domains', groups: domainResult.groups, n: domainResult.n, h: domainResult.h, df: domainResult.df, p: domainResult.p })

    const low = finite(closed.filter((row) => row.complexity_tier === 'low').map((row) => row.days_to_close))
    const high = finite(closed.filter((row) => row.complexity_tier !== 'low').map((row) => row.days_to_close))
    const tierMW = mannWhitney(low, high)
    if (tierMW) results.push({ label: 'Low vs. medium/high complexity (Mann–Whitney)', groups: 2, n: tierMW.n1 + tierMW.n2, h: Math.abs(tierMW.z), df: 1, p: tierMW.p })

    const cross = finite(closed.filter((row) => row.is_cross_domain).map((row) => row.days_to_close))
    const single = finite(closed.filter((row) => !row.is_cross_domain).map((row) => row.days_to_close))
    const crossMW = mannWhitney(cross, single)
    if (crossMW) results.push({ label: 'Cross-domain vs. single-domain (Mann–Whitney)', groups: 2, n: crossMW.n1 + crossMW.n2, h: Math.abs(crossMW.z), df: 1, p: crossMW.p })

    const bug = finite(closed.filter((row) => row.primary_type === 'bug').map((row) => row.days_to_close))
    const feature = finite(closed.filter((row) => row.primary_type === 'feature-request').map((row) => row.days_to_close))
    const bugMW = mannWhitney(bug, feature)
    if (bugMW) results.push({ label: 'Bug vs. feature-request (Mann–Whitney)', groups: 2, n: bugMW.n1 + bugMW.n2, h: Math.abs(bugMW.z), df: 1, p: bugMW.p })

    return results
  }, [closed, types, domains])

  const resolutionOutliers = useMemo(
    () => iqrOutliers(finite(closed.map((row) => row.days_to_close))),
    [closed],
  )
  const topOutliers = useMemo(
    () => [...closed].sort((a, b) => (b.days_to_close ?? 0) - (a.days_to_close ?? 0)).slice(0, 12),
    [closed],
  )
  const logHistogram = useMemo(() => {
    const values = finite(closed.map((row) => row.days_to_close)).map((value) => Math.log10(value + 1))
    return histogram(values, 26).map((bin) => ({
      ...bin,
      label: `${bin.start.toFixed(1)}–${bin.end.toFixed(1)}`,
    }))
  }, [closed])
  const resolutionSummary = useMemo(() => summarize(finite(closed.map((row) => row.days_to_close))), [closed])

  const boxGroups: BoxGroup[] = boxes.map((box) => ({
    key: box.key,
    label: titleCase(box.label),
    color: typeColor(box.key),
    box: box.box,
  }))

  const significant = tests.filter((test) => test.p < 0.05).length
  const strongest = matrix.cells
    .filter((cell) => cell.x !== cell.y && cell.value != null)
    .sort((a, b) => Math.abs(b.value ?? 0) - Math.abs(a.value ?? 0))[0]
  const strongestLabel = strongest
    ? `${CORRELATION_COLUMNS.find((column) => column.key === strongest.x)?.label} × ${CORRELATION_COLUMNS.find((column) => column.key === strongest.y)?.label}`
    : '—'

  return (
    <div>
      <PageHeader
        eyebrow="Advanced Statistical Analysis"
        title="Correlation, regression, and distribution diagnostics"
        description="These analyses are computed deterministically from the filtered records. They are observational: no experiment or randomization is present, so associations should not be read as causal effects."
        actions={
          <>
            <Badge tone="slate">{formatNumber(closed.length)} closed issues</Badge>
            {activeFilterCount ? <Badge tone="indigo">{activeFilterCount} filters</Badge> : null}
          </>
        }
      />

      {filtered.length < 100 ? <div className="mb-4"><SampleWarning n={filtered.length}>Statistical tests need adequate sample sizes. Treat all p-values below as unstable.</SampleWarning></div> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Closed sample" value={formatNumber(closed.length)} hint="Resolution models use only closed issues" icon={FlaskConical} tone="indigo" />
        <KpiCard label="Median resolution" value={formatDays(kpis.medianResolution)} hint={`Mean ${formatDays(kpis.meanResolution)} · p90 ${formatDays(kpis.p90Resolution)}`} icon={Sigma} tone="amber" />
        <KpiCard label="Strongest association" value={strongest ? strongest.value!.toFixed(2) : '—'} hint={strongestLabel} icon={TrendingUp} tone="teal" />
        <KpiCard label="Significant tests" value={`${significant}/${tests.length}`} hint="α = 0.05, unadjusted for multiple comparisons" icon={GitCompareArrows} tone="rose" />
        <KpiCard label="Regression R²" value={regression ? formatNumber(regression.r2, 3) : '—'} hint={regression ? `n=${formatNumber(regression.n)} · adj. R² ${formatNumber(regression.adjR2, 3)}` : 'Insufficient sample'} icon={Table2} tone="sky" />
        <KpiCard label="IQR outliers" value={formatNumber(resolutionOutliers.count)} hint={`Above ${formatDays(resolutionOutliers.upperFence)} · ${formatPct((resolutionOutliers.count / Math.max(1, closed.length)) * 100)} of closed issues`} icon={AlertTriangle} tone="slate" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-col gap-2 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-sm font-semibold">Correlation matrix</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {method === 'spearman' ? 'Spearman rank correlation' : 'Pearson linear correlation'} among numeric signals for closed issues. Pairwise complete observations.
              </p>
            </div>
            <SegmentedControl
              value={method}
              onChange={setMethod}
              options={[
                { value: 'spearman', label: 'Spearman' },
                { value: 'pearson', label: 'Pearson' },
              ]}
            />
          </div>
          <div className="p-4">
            <CorrelationHeatmap
              labels={CORRELATION_COLUMNS.map((column) => column.label)}
              values={matrixValues}
              nValues={CORRELATION_COLUMNS.map((row) =>
                CORRELATION_COLUMNS.map((column) => matrix.cells.find((item) => item.x === row.key && item.y === column.key)?.n ?? 0),
              )}
            />
            <div className="mt-3 rounded-xl border p-3 text-[10px] leading-relaxed text-[var(--text-muted)]" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
              <strong className="text-[var(--text)]">Reading the matrix.</strong> Resolution is days-to-close. Spearman is preferred because resolution is strongly right-skewed. Labels, domains, comments, and issue references all accumulate over time, so they partly encode issue age. Use the regression below only as an adjusted description, not as a causal model.
            </div>
          </div>
        </Card>

        <ChartCard title="Resolution distribution (log scale)" description="Histogram of log10(days + 1) for closed issues. The log scale makes the heavy tail legible.">
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={logHistogram} margin={{ top: 8, right: 8, left: -22, bottom: 22 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="label" tick={{ fill: 'var(--chart-tick)', fontSize: 8 }} interval={4} angle={-30} textAnchor="end" axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                <Bar dataKey="count" name="Issues" fill={PALETTE.indigo} radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 space-y-1">
            <StatRow label="Median" value={formatDays(resolutionSummary.median)} />
            <StatRow label="Mean" value={formatDays(resolutionSummary.mean)} />
            <StatRow label="p90 / p95" value={`${formatDays(resolutionSummary.p90)} / ${formatDays(resolutionSummary.p95)}`} />
            <StatRow label="Max" value={formatDays(resolutionSummary.max)} />
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-sm font-semibold">OLS regression: log10(days + 1)</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Observational model on up to 12,000 closed issues. Coefficients are changes in log10 days, all else equal in the model.</p>
            </div>
            {regression ? <Badge tone="indigo">R² {formatNumber(regression.r2, 3)}</Badge> : null}
          </div>
          <div className="overflow-auto p-4">
            {regression ? (
              <>
                <table className="w-full">
                  <thead>
                    <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                      <th className="table-head">Term</th>
                      <th className="table-head text-right">Estimate</th>
                      <th className="table-head text-right">Std. error</th>
                      <th className="table-head text-right">t</th>
                      <th className="table-head text-right">p</th>
                    </tr>
                  </thead>
                  <tbody>
                    {regression.coefficients.map((coefficient) => (
                      <tr key={coefficient.name} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                        <td className="table-cell font-medium">{coefficient.name}</td>
                        <td className="table-cell text-right tabular-nums">{coefficient.estimate.toFixed(4)}</td>
                        <td className="table-cell text-right tabular-nums">{coefficient.stdError == null ? '—' : coefficient.stdError.toFixed(4)}</td>
                        <td className="table-cell text-right tabular-nums">{coefficient.t == null ? '—' : coefficient.t.toFixed(2)}</td>
                        <td className="table-cell text-right tabular-nums">
                          <span className={coefficient.p != null && coefficient.p < 0.05 ? 'font-semibold text-teal-600 dark:text-teal-400' : ''}>{formatP(coefficient.p)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
                  <div className="rounded-lg border p-2" style={{ borderColor: 'var(--border)' }}><div className="text-[var(--text-muted)]">n</div><div className="font-semibold">{formatNumber(regression.n)}</div></div>
                  <div className="rounded-lg border p-2" style={{ borderColor: 'var(--border)' }}><div className="text-[var(--text-muted)]">Adj. R²</div><div className="font-semibold">{regression.adjR2.toFixed(3)}</div></div>
                  <div className="rounded-lg border p-2" style={{ borderColor: 'var(--border)' }}><div className="text-[var(--text-muted)]">RMSE</div><div className="font-semibold">{regression.rmse.toFixed(3)}</div></div>
                </div>
              </>
            ) : (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">At least 50 closed issues are required to fit the model.</div>
            )}
          </div>
        </Card>

        <ChartCard title="Predicted vs. actual resolution" description="Each point is a closed issue in the regression sample. The diagonal is perfect prediction; dispersion shows how much variation the model leaves unexplained.">
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: -14, bottom: 14 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis type="number" dataKey="actualLog" name="Actual log10 days" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} domain={[0, 4]} tickFormatter={(value: number) => formatDays(10 ** value - 1, 0)} />
                <YAxis type="number" dataKey="predictedLog" name="Predicted log10 days" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} domain={[0, 4]} tickFormatter={(value: number) => formatDays(10 ** value - 1, 0)} />
                <ZAxis range={[12, 12]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={
                    <ChartTooltip
                      formatter={(value, name) => (name === 'Actual log10 days' ? formatDays(10 ** Number(value) - 1) : formatDays(10 ** Number(value) - 1))}
                    />
                  }
                />
                <Scatter data={regression?.scatter ?? []} name="Closed issues" fill={PALETTE.indigo} fillOpacity={0.3} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">
            {regression ? `Model R² = ${regression.r2.toFixed(3)}. Most variation in resolution is unexplained by these structural predictors.` : 'Regression unavailable for this population.'}
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="text-sm font-semibold">Group difference tests</h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">Kruskal–Wallis for 3+ groups; Mann–Whitney for two. Tests use rank-based methods because resolution is skewed. p-values are unadjusted.</p>
          </div>
          <div className="overflow-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <th className="table-head">Hypothesis</th>
                  <th className="table-head text-right">Groups</th>
                  <th className="table-head text-right">n</th>
                  <th className="table-head text-right">Statistic</th>
                  <th className="table-head text-right">p</th>
                  <th className="table-head">Result</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((test) => (
                  <tr key={test.label} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <td className="table-cell max-w-[280px] whitespace-normal">{test.label}</td>
                    <td className="table-cell text-right">{test.groups}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(test.n)}</td>
                    <td className="table-cell text-right tabular-nums">{test.h.toFixed(2)}</td>
                    <td className="table-cell text-right tabular-nums">{formatP(test.p)}</td>
                    <td className="table-cell">
                      <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${test.p < 0.05 ? 'bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-500/10 dark:text-slate-300'}`}>
                        {test.p < 0.05 ? 'significant' : 'not significant'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t px-5 py-3 text-[10px] leading-relaxed text-[var(--text-muted)]" style={{ borderColor: 'var(--border)' }}>
            Statistical significance is not practical importance. With tens of thousands of records, small differences can be significant. Effect sizes and medians are shown alongside p-values on the relevant pages.
          </div>
        </Card>

        <ChartCard title="Resolution by issue type (box plot)" description="Types with at least 40 closed issues. Log-scaled. Hover a box for exact quartiles and outlier counts.">
          <BoxPlot groups={boxGroups} height={320} logScale />
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <h3 className="text-sm font-semibold">Longest-running closed issues</h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">The extreme right tail. These observations dominate mean resolution and are worth inspecting individually.</p>
          </div>
          <div className="max-h-[360px] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0" style={{ background: 'var(--surface)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <th className="table-head">#</th>
                  <th className="table-head">Title</th>
                  <th className="table-head">Type</th>
                  <th className="table-head">Created</th>
                  <th className="table-head text-right">Days</th>
                  <th className="table-head text-right">Cx</th>
                </tr>
              </thead>
              <tbody>
                {topOutliers.map((row) => (
                  <tr key={row.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <td className="table-cell font-mono text-[10px] text-[var(--text-muted)]">{row.number}</td>
                    <td className="table-cell max-w-[360px] truncate"><a href={row.url} target="_blank" rel="noreferrer" className="hover:underline">{row.title}</a></td>
                    <td className="table-cell text-[10px]">{titleCase(row.primary_type)}</td>
                    <td className="table-cell text-[10px] text-[var(--text-muted)]">{row.created_at.slice(0, 10)}</td>
                    <td className="table-cell text-right font-semibold tabular-nums">{formatNumber(row.days_to_close, 0)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(row.complexity_score, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="text-amber-600" />
            <h3 className="text-sm font-semibold">Outlier and tail diagnostics</h3>
          </div>
          <div className="mt-3 space-y-1">
            <StatRow label="IQR lower fence" value={formatDays(resolutionOutliers.lowerFence)} />
            <StatRow label="IQR upper fence" value={formatDays(resolutionOutliers.upperFence)} />
            <StatRow label="Outlier count" value={formatNumber(resolutionOutliers.count)} tone="amber" />
            <StatRow label="Share of closed" value={formatPct((resolutionOutliers.count / Math.max(1, closed.length)) * 100)} />
            <StatRow label="Mean / median" value={`${formatNumber((resolutionSummary.mean ?? 0) / Math.max(1e-9, resolutionSummary.median ?? 1), 1)}×`} />
            <StatRow label="Max resolution" value={formatDays(resolutionSummary.max)} tone="rose" />
            <StatRow label="p99 (approx.)" value={formatDays(quantile99(finite(closed.map((row) => row.days_to_close))))} />
          </div>
          <div className="mt-3 rounded-xl border p-3 text-[10px] leading-relaxed text-[var(--text-muted)]" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
            A small number of extremely old issues inflate averages. Median and percentile-based reporting is more robust for service-level discussions. Outliers are not necessarily data errors; some represent long-lived epics or low-priority work.
          </div>
        </Card>
      </div>
    </div>
  )
}

function quantile99(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))]
}
