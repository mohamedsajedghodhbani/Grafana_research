import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { Boxes, Globe2, Layers, Link2, SplitSquareVertical, Timer } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Card, ChartCard, KpiCard, ProgressBar, SampleWarning } from '../components/ui'
import { AXIS_PROPS, BoxPlot, ChartTooltip, GRID_PROPS, HeatmapGrid, type BoxGroup } from '../components/charts/ChartKit'
import { computeKpis, domainCombos, domainStats, splitTokens } from '../lib/analytics'
import { PALETTE, TIER_COLORS, colorFor, tierColor } from '../lib/colors'
import { formatCompact, formatDays, formatNumber, formatPct, titleCase } from '../lib/format'
import { boxStats, finite, median } from '../lib/stats'
import { useApp } from '../state/app'

export function Domains() {
  const { filtered, toggleFilter, filters, activeFilterCount } = useApp()
  const kpis = computeKpis(filtered)
  const domains = useMemo(() => domainStats(filtered), [filtered])
  const combos = useMemo(() => domainCombos(filtered, 18), [filtered])
  const top = domains.filter((domain) => domain.key !== 'Unclassified').slice(0, 10)

  const cross = useMemo(() => filtered.filter((row) => row.is_cross_domain), [filtered])
  const single = useMemo(() => filtered.filter((row) => !row.is_cross_domain), [filtered])
  const crossMedian = median(finite(cross.filter((row) => row.state === 'closed').map((row) => row.days_to_close)))
  const singleMedian = median(finite(single.filter((row) => row.state === 'closed').map((row) => row.days_to_close)))
  const crossClosed = cross.filter((row) => row.state === 'closed')
  const singleClosed = single.filter((row) => row.state === 'closed')

  const boxGroups: BoxGroup[] = [
    {
      key: 'cross',
      label: 'Cross-domain',
      color: PALETTE.rose,
      box: boxStats(finite(crossClosed.map((row) => row.days_to_close))),
    },
    {
      key: 'single',
      label: 'Single-domain',
      color: PALETTE.teal,
      box: boxStats(finite(singleClosed.map((row) => row.days_to_close))),
    },
    {
      key: 'unclassified',
      label: 'Unclassified',
      color: PALETTE.slateLight,
      box: boxStats(finite(filtered.filter((row) => row.state === 'closed' && !row.keyword_domains).map((row) => row.days_to_close))),
    },
  ].filter((group) => group.box != null)

  const cooccurrence = useMemo(() => {
    const labels = top.map((domain) => domain.key)
    const values = labels.map((row) =>
      labels.map((column) => {
        if (row === column) return filtered.filter((issue) => splitTokens(issue.keyword_domains).includes(row)).length
        return filtered.filter((issue) => {
          const tokens = splitTokens(issue.keyword_domains)
          return tokens.includes(row) && tokens.includes(column)
        }).length
      }),
    )
    return { labels, values }
  }, [filtered, top])

  const tierMatrix = useMemo(() => {
    const rows = top.map((domain) => domain.key)
    const values = rows.map((domain) =>
      (['low', 'medium', 'high'] as const).map(
        (tier) => filtered.filter((row) => splitTokens(row.keyword_domains).includes(domain) && row.complexity_tier === tier).length,
      ),
    )
    return { rows, values }
  }, [filtered, top])

  const domainScatter = useMemo(
    () =>
      domains
        .filter((domain) => domain.key !== 'Unclassified' && domain.n >= 10 && domain.medianResolution != null)
        .map((domain) => ({
          domain: domain.key,
          n: domain.n,
          median: domain.medianResolution ?? 0,
          closure: (domain.closureRate ?? 0) * 100,
        })),
    [domains],
  )

  const unclassified = filtered.filter((row) => !row.keyword_domains).length
  const maxDomain = Math.max(...domains.map((domain) => domain.n), 1)

  return (
    <div>
      <PageHeader
        eyebrow="Domains"
        title="Where the work concentrates across technical domains"
        description="Normalized domain tokens are multi-valued: an issue can belong to several domains. Cross-domain means more than one normalized domain. Unclassified issues (~9.3% of the full dataset) are a missing-data bucket, not a domain."
        actions={
          <>
            <Badge tone="slate">{domains.length} domain groups</Badge>
            {filters.domains.length ? (
              <button type="button" className="btn h-8" onClick={() => toggleFilter('domains', filters.domains[0])}>
                Clear first domain
              </button>
            ) : null}
            {activeFilterCount ? <Badge tone="indigo">{activeFilterCount} filters</Badge> : null}
          </>
        }
      />

      {filtered.length < 30 ? <div className="mb-4"><SampleWarning n={filtered.length} /></div> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Cross-domain" value={formatPct((kpis.crossDomainPct ?? 0) * 100)} hint={`${formatNumber(cross.length)} issues span more than one domain`} icon={SplitSquareVertical} tone="rose" />
        <KpiCard label="Single-domain" value={formatNumber(single.length)} hint={`${formatPct((single.length / Math.max(1, filtered.length)) * 100)} of issues in scope`} icon={Globe2} tone="teal" />
        <KpiCard label="Cross-domain median" value={formatDays(crossMedian)} hint={`${formatNumber(crossClosed.length)} closed cross-domain issues`} icon={Timer} tone="amber" />
        <KpiCard label="Single-domain median" value={formatDays(singleMedian)} hint={`${formatNumber(singleClosed.length)} closed single-domain issues`} icon={Timer} tone="sky" />
        <KpiCard label="Domain-covered" value={formatPct(100 - (unclassified / Math.max(1, filtered.length)) * 100)} hint={`${formatNumber(unclassified)} issues are unclassified`} icon={Layers} tone="indigo" />
        <KpiCard label="Max domains / issue" value={formatNumber(Math.max(...filtered.map((row) => row.n_domains), 0))} hint={`Mean ${formatNumber(filtered.reduce((sum, row) => sum + row.n_domains, 0) / Math.max(1, filtered.length), 1)} normalized domains`} icon={Boxes} tone="slate" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Domain volume and resolution" description="Top domains by issue count, with median resolution among closed issues. Click a bar to filter by domain.">
          <div className="h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top} layout="vertical" margin={{ top: 4, right: 24, left: 10, bottom: 4 }}>
                <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
                <XAxis type="number" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatCompact(value)} />
                <YAxis type="category" dataKey="key" width={122} tick={{ fill: 'var(--chart-tick)', fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: string) => titleCase(value)} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                <Bar
                  dataKey="n"
                  name="Issues"
                  radius={[0, 4, 4, 0]}
                  onClick={(entry: { payload?: { key?: string } }) => {
                    const key = entry?.payload?.key
                    if (key) toggleFilter('domains', key)
                  }}
                >
                  {top.map((domain, index) => (
                    <Cell key={domain.key} fill={colorFor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 grid gap-x-4 gap-y-1 text-[10px] text-[var(--text-muted)] sm:grid-cols-2">
            {top.slice(0, 6).map((domain) => (
              <div key={domain.key} className="flex justify-between gap-2">
                <span className="truncate">{titleCase(domain.key)}</span>
                <span className="shrink-0 font-semibold text-[var(--text)]">median {formatDays(domain.medianResolution)}</span>
              </div>
            ))}
          </div>
        </ChartCard>

        <ChartCard title="Cross vs. single-domain" description="Issues with more than one normalized domain, compared with single-domain and unclassified issues. Closed issues only for resolution.">
          <div className="space-y-3">
            {[
              { label: 'Cross-domain', count: cross.length, median: crossMedian, color: PALETTE.rose },
              { label: 'Single-domain', count: single.length, median: singleMedian, color: PALETTE.teal },
              { label: 'Unclassified', count: unclassified, median: median(finite(filtered.filter((row) => row.state === 'closed' && !row.keyword_domains).map((row) => row.days_to_close))), color: PALETTE.slateLight },
            ].map((group) => (
              <div key={group.label}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                    <span className="h-2 w-2 rounded-full" style={{ background: group.color }} />
                    {group.label}
                  </span>
                  <span className="font-semibold">{formatNumber(group.count)} · {formatDays(group.median)}</span>
                </div>
                <ProgressBar value={(group.count / Math.max(1, filtered.length)) * 100} tone={group.label === 'Cross-domain' ? 'rose' : group.label === 'Single-domain' ? 'teal' : 'indigo'} className="mt-1" />
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl border p-3 text-[10px] leading-relaxed text-[var(--text-muted)]" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
            Cross-domain issues have a higher median resolution in the full dataset (25.0 vs. 5.1 days). This is descriptive: domain breadth may proxy for scope, review load, and coordination, not cause delay.
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard title="Resolution distribution by domain breadth" description="Box plot of days-to-close for cross-domain, single-domain, and unclassified issues. Log-scaled. Hover for exact quartiles.">
          <BoxPlot groups={boxGroups} height={340} logScale />
        </ChartCard>

        <ChartCard title="Domain combinations" description="Most frequent normalized domain combinations. Multi-token combinations indicate work that spans areas.">
          <div className="h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={combos} layout="vertical" margin={{ top: 4, right: 20, left: 6, bottom: 4 }}>
                <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
                <XAxis type="number" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatCompact(value)} />
                <YAxis type="category" dataKey="key" width={158} tick={{ fill: 'var(--chart-tick)', fontSize: 8 }} axisLine={false} tickLine={false} />
                <Tooltip
                  content={
                    <ChartTooltip
                      formatter={(value, name) => (name === 'Median resolution' ? formatDays(Number(value)) : `${formatNumber(Number(value))} issues`)}
                    />
                  }
                />
                <Bar dataKey="n" name="Issues" fill={PALETTE.violet} radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Combinations are sorted by volume. A long tail of rare combinations is not shown.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Domain co-occurrence" description="Number of issues that contain both the row and column domain. Diagonal cells are the domain's own volume. Higher off-diagonal values mean domains frequently appear together.">
          <HeatmapGrid rows={cooccurrence.labels.map((label) => titleCase(label))} columns={cooccurrence.labels.map((label) => titleCase(label).slice(0, 9))} values={cooccurrence.values} color={PALETTE.indigo} rowWidth={112} />
          <div className="mt-2 text-[10px] text-[var(--text-muted)]">Multi-valued domains mean the diagonal is the number of issues containing that domain, not the number of issues where it is the only domain.</div>
        </ChartCard>

        <ChartCard title="Domain × complexity tier" description="Counts of issues in each top domain by complexity tier. Useful for routing and estimation.">
          <HeatmapGrid rows={tierMatrix.rows.map((row) => titleCase(row))} columns={['Low', 'Med', 'High']} values={tierMatrix.values} color={PALETTE.teal} rowWidth={112} />
          <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-[var(--text-muted)]">
            {(['low', 'medium', 'high'] as const).map((tier) => (
              <span key={tier} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: TIER_COLORS[tier] }} />
                {tier}
              </span>
            ))}
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-sm font-semibold">Domain table</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Volume, closure, resolution, and complexity by normalized domain. Click a row to filter.</p>
            </div>
            <span className="label-caps">{domains.length} domains</span>
          </div>
          <div className="max-h-[400px] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0" style={{ background: 'var(--surface)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <th className="table-head">Domain</th>
                  <th className="table-head text-right">Issues</th>
                  <th className="table-head text-right">Open</th>
                  <th className="table-head text-right">Closure</th>
                  <th className="table-head text-right">Median</th>
                  <th className="table-head text-right">Avg cx</th>
                  <th className="table-head">Share</th>
                </tr>
              </thead>
              <tbody>
                {domains.map((domain) => (
                  <tr
                    key={domain.key}
                    className="cursor-pointer border-b transition-colors last:border-0 hover:bg-[var(--surface-muted)]"
                    style={{ borderColor: 'var(--border)' }}
                    onClick={() => domain.key !== 'Unclassified' && toggleFilter('domains', domain.key)}
                  >
                    <td className="table-cell font-medium">{titleCase(domain.key)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(domain.n)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(domain.open)}</td>
                    <td className="table-cell text-right tabular-nums">{formatPct((domain.closureRate ?? 0) * 100)}</td>
                    <td className="table-cell text-right tabular-nums">{formatDays(domain.medianResolution)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(domain.avgComplexity, 1)}</td>
                    <td className="table-cell">
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                        <div className="h-full rounded-full" style={{ width: `${(domain.n / maxDomain) * 100}%`, background: PALETTE.teal }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <ChartCard title="Domain volume vs. closure" description="Top domains with at least 10 issues. Bubble size is median resolution. Domains in the lower-right have high volume and relatively low closure.">
          <div className="h-[400px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 14, left: -18, bottom: 14 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis type="number" dataKey="n" name="Issues" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatCompact(value)} />
                <YAxis type="number" dataKey="closure" name="Closure rate" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} domain={[0, 100]} tickFormatter={(value: number) => `${value}%`} />
                <ZAxis type="number" dataKey="median" range={[30, 260]} />
                <Tooltip
                  content={
                    <ChartTooltip
                      formatter={(value, name) => (name === 'Closure rate' ? formatPct(Number(value)) : name === 'Median resolution' ? formatDays(Number(value)) : formatNumber(Number(value)))}
                    />
                  }
                />
                <Scatter data={domainScatter} name="Domains" fill={PALETTE.sky} fillOpacity={0.55} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">Closure rates are high across most domains because the dataset is dominated by old, closed issues. Compare within age cohorts before acting.</div>
        </ChartCard>
      </div>
    </div>
  )
}
