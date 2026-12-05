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
import { Boxes, Gauge, Layers, Sigma, Timer, TrendingUp } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Card, ChartCard, KpiCard, ProgressBar, SampleWarning } from '../components/ui'
import {
  AXIS_PROPS,
  BoxPlot,
  ChartTooltip,
  GRID_PROPS,
  HeatmapGrid,
  ParallelCoordinates,
  type BoxGroup,
} from '../components/charts/ChartKit'
import {
  binnedComplexityResolution,
  complexityBox,
  computeKpis,
  groupStats,
  scatterSample,
  tierStats,
} from '../lib/analytics'
import { PALETTE, TIER_COLORS, colorFor, tierColor, typeColor } from '../lib/colors'
import { formatCompact, formatDays, formatNumber, formatPct, titleCase } from '../lib/format'
import { boxStats, finite, histogram, spearman, summarize } from '../lib/stats'
import { useApp } from '../state/app'

export function Complexity() {
  const { filtered, toggleFilter, filters, activeFilterCount } = useApp()
  const kpis = computeKpis(filtered)
  const tiers = tierStats(filtered)
  const boxes = useMemo(() => complexityBox(filtered), [filtered])
  const scatter = useMemo(() => scatterSample(filtered, 2200), [filtered])
  const heat = useMemo(() => binnedComplexityResolution(filtered), [filtered])
  const closed = useMemo(() => filtered.filter((row) => row.state === 'closed' && row.days_to_close != null), [filtered])
  const correlation = useMemo(
    () => spearman(closed.map((row) => row.complexity_score), closed.map((row) => row.days_to_close!)),
    [closed],
  )
  const complexityValues = useMemo(() => finite(filtered.map((row) => row.complexity_score)), [filtered])
  const complexitySummary = useMemo(() => summarize(complexityValues), [complexityValues])
  const complexityHistogram = useMemo(() => histogram(complexityValues, 26), [complexityValues])

  const boxGroups: BoxGroup[] = boxes.map((entry) => ({
    key: entry.key,
    label: titleCase(entry.label),
    color: tierColor(entry.key),
    box: entry.box,
  }))

  const heatRows = ['0–10', '10–20', '20–30', '30–40', '40–50', '50–65']
  const heatCols = ['<1d', '1–7d', '7–30d', '30–90d', '90–365d', '365d+']
  const heatValues = heatRows.map((row) =>
    heatCols.map((column) => heat.find((cell) => cell.complexity === row && cell.resolution === column)?.count ?? 0),
  )

  const tierTypeRows = useMemo(() => {
    const types = [...new Set(filtered.filter((row) => row.primary_type !== 'Untyped').map((row) => row.primary_type))]
    const counts = new Map<string, number>()
    for (const row of filtered) {
      if (row.primary_type === 'Untyped') continue
      const key = `${row.complexity_tier}|${row.primary_type}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return types
      .map((type) => {
        const total = filtered.filter((row) => row.primary_type === type).length
        return {
          type,
          total,
          low: counts.get(`low|${type}`) ?? 0,
          medium: counts.get(`medium|${type}`) ?? 0,
          high: counts.get(`high|${type}`) ?? 0,
        }
      })
      .filter((row) => row.total >= 30)
      .sort((a, b) => b.total - a.total)
      .slice(0, 10)
  }, [filtered])

  const parallelAxes = useMemo(() => {
    const sample = scatter.slice(0, 260)
    if (!sample.length) return []
    const axes = [
      { key: 'complexity_score', label: 'Complexity' },
      { key: 'n_labels', label: 'Labels' },
      { key: 'n_domains', label: 'Domains' },
      { key: 'body_words', label: 'Body words' },
      { key: 'comments', label: 'Comments' },
      { key: 'days_to_close', label: 'Days to close' },
    ] as const
    return axes.map((axis) => {
      const values = finite(sample.map((row) => Number(row[axis.key])))
      return {
        key: axis.key,
        label: axis.label,
        min: Math.min(...values),
        max: Math.max(...values),
        format: axis.key === 'days_to_close' ? (value: number) => formatDays(value, 0) : (value: number) => formatCompact(value),
      }
    })
  }, [scatter])

  const parallelRows = useMemo(
    () =>
      scatter.slice(0, 260).map((row) => ({
        values: [row.complexity_score, row.n_labels, row.n_domains, row.body_words, row.comments, row.days_to_close ?? 0],
        color: tierColor(row.complexity_tier),
        label: `#${row.number}`,
      })),
    [scatter],
  )

  const componentCorrelations = useMemo(() => {
    const definitions: Array<{ key: keyof typeof closed[number]; label: string }> = [
      { key: 'complexity_score', label: 'Complexity' },
      { key: 'n_labels', label: 'Labels' },
      { key: 'n_domains', label: 'Domains' },
      { key: 'body_words', label: 'Body words' },
      { key: 'comments', label: 'Comments' },
      { key: 'sub_issues_total', label: 'Sub-issues' },
      { key: 'checklist_total', label: 'Checklist items' },
      { key: 'n_issue_refs', label: 'Issue refs' },
      { key: 'days_to_close', label: 'Days to close' },
    ]
    return definitions.map((definition) => {
      const result = spearman(
        closed.map((row) => Number(row[definition.key])),
        closed.map((row) => row.days_to_close!),
      )
      return { ...definition, rho: result?.rho ?? null, n: result?.n ?? 0 }
    })
  }, [closed])

  const low = tiers.find((tier) => tier.key === 'low')
  const medium = tiers.find((tier) => tier.key === 'medium')
  const high = tiers.find((tier) => tier.key === 'high')
  const boxSample = scatter.length

  return (
    <div>
      <PageHeader
        eyebrow="Complexity"
        title="Complexity, effort signals, and resolution"
        description="The dataset provides a 0–64 complexity score and three tiers (low < 25, medium 25–49.9, high ≥ 50). This page examines how complexity relates to resolution, label load, and structural signals without treating the score as ground truth."
        actions={
          <>
            <Badge tone="slate">{formatNumber(filtered.length)} issues</Badge>
            {activeFilterCount ? <Badge tone="indigo">{activeFilterCount} filters</Badge> : null}
          </>
        }
      />

      {filtered.length < 30 ? <div className="mb-4"><SampleWarning n={filtered.length} /></div> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Mean complexity" value={formatNumber(kpis.avgComplexity, 1)} hint={`Median ${formatNumber(kpis.medianComplexity, 1)} · range 0–64`} icon={Gauge} tone="indigo" />
        <KpiCard label="Low tier" value={formatNumber(low?.n ?? 0)} hint={`${formatPct((low?.share ?? 0) * 100)} of scope · median ${formatDays(low?.medianResolution)}`} icon={Layers} tone="teal" />
        <KpiCard label="Medium tier" value={formatNumber(medium?.n ?? 0)} hint={`${formatPct((medium?.share ?? 0) * 100)} of scope · median ${formatDays(medium?.medianResolution)}`} icon={Layers} tone="amber" />
        <KpiCard label="High tier" value={formatNumber(high?.n ?? 0)} hint={`${formatPct((high?.share ?? 0) * 100)} of scope · median ${formatDays(high?.medianResolution)}`} icon={Layers} tone="rose" />
        <KpiCard label="Spearman ρ" value={correlation ? correlation.rho.toFixed(2) : '—'} hint={correlation ? `Complexity vs. resolution · n=${formatNumber(correlation.n)}` : 'Not enough closed issues'} icon={Sigma} tone="sky" />
        <KpiCard label="High-tier median" value={formatDays(high?.medianResolution)} hint={low?.medianResolution ? `${((high?.medianResolution ?? 0) / Math.max(1e-9, low.medianResolution)).toFixed(1)}× the low-tier median` : undefined} icon={Timer} tone="rose" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Complexity score distribution" description="Histogram of the provided complexity score across all issues in scope. The scale is bounded at 64, with a long low-complexity mode.">
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={complexityHistogram} margin={{ top: 8, right: 10, left: -22, bottom: 20 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="start" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => value.toFixed(0)} label={{ value: 'Complexity score', position: 'insideBottom', offset: -10, fontSize: 9, fill: 'var(--chart-tick)' }} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip
                  content={
                    <ChartTooltip
                      formatter={(value) => `${formatNumber(Number(value))} issues`}
                      labelFormatter={(label) => `Score ${Number(label).toFixed(0)}–${(Number(label) + (complexitySummary.max ?? 65) / 26).toFixed(0)}`}
                    />
                  }
                />
                <Bar dataKey="count" name="Issues" radius={[2, 2, 0, 0]}>
                  {complexityHistogram.map((bin) => (
                    <Cell key={bin.start} fill={bin.start < 25 ? TIER_COLORS.low : bin.start < 50 ? TIER_COLORS.medium : TIER_COLORS.high} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap gap-4">
            <span className="text-[10px] text-[var(--text-muted)]">Median {formatNumber(complexitySummary.median, 1)} · mean {formatNumber(complexitySummary.mean, 1)} · p90 {formatNumber(complexitySummary.p90, 1)} · sd {formatNumber(complexitySummary.sd, 1)}</span>
            <span className="ml-auto flex items-center gap-3 text-[10px]">
              {(['low', 'medium', 'high'] as const).map((tier) => (
                <span key={tier} className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                  <span className="h-2 w-2 rounded-full" style={{ background: TIER_COLORS[tier] }} />
                  {tier}
                </span>
              ))}
            </span>
          </div>
        </ChartCard>

        <ChartCard title="Tier composition" description="Share of issues in each complexity tier, with median resolution among closed issues.">
          <div className="space-y-4 pt-2">
            {tiers.map((tier) => (
              <div key={tier.key} className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs font-semibold capitalize">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: tierColor(tier.key) }} />
                    {tier.key}
                  </span>
                  <span className="text-xs font-semibold tabular-nums">{formatNumber(tier.n)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                  <span>{formatPct((tier.share ?? 0) * 100)} of scope</span>
                  <span>median {formatDays(tier.medianResolution)}</span>
                </div>
                <ProgressBar value={(tier.share ?? 0) * 100} tone={tier.key === 'low' ? 'teal' : tier.key === 'medium' ? 'amber' : 'rose'} className="mt-1.5" />
                <div className="mt-1.5 text-[10px] text-[var(--text-muted)]">Open {formatNumber(tier.open)} · closure {formatPct((tier.closureRate ?? 0) * 100)}</div>
              </div>
            ))}
            <div className="rounded-xl border p-3 text-[10px] leading-relaxed text-[var(--text-muted)]" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
              The high tier is very small. In the full dataset it contains only 44 issues, so its median is sensitive to a handful of observations.
            </div>
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard title="Resolution by complexity tier (box plot)" description="Closed issues only. Log-scaled axis. Hover a box for exact quartiles and outlier counts.">
          <BoxPlot groups={boxGroups} height={340} logScale />
        </ChartCard>

        <ChartCard title="Complexity vs. resolution" description={`Deterministic sample of ${formatNumber(boxSample)} closed issues. Bubble size reflects comment count. A positive but moderate relationship is expected.`}>
          <div className="h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 16, left: -14, bottom: 14 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis type="number" dataKey="complexity_score" name="Complexity" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} domain={[0, 65]} />
                <YAxis type="number" dataKey="days_to_close" name="Days to close" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} scale="log" domain={[0.2, 'auto']} tickFormatter={(value: number) => formatDays(value, 0)} />
                <ZAxis type="number" dataKey="comments" range={[16, 180]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={
                    <ChartTooltip
                      formatter={(value, name) => (name === 'Days to close' ? formatDays(Number(value)) : formatNumber(Number(value)))}
                    />
                  }
                />
                <Scatter data={scatter} name="Closed issues" fill={PALETTE.indigo} fillOpacity={0.28} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">
            ρ = {correlation ? correlation.rho.toFixed(3) : '—'} (n = {formatNumber(correlation?.n ?? 0)}). The association is moderate; complexity alone does not predict resolution time.
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard title="Complexity × resolution heatmap" description="Counts of closed issues by complexity bin and resolution bucket. Darker cells indicate larger concentrations.">
          <HeatmapGrid rows={heatRows} columns={heatCols} values={heatValues} color={PALETTE.indigo} rowWidth={64} />
          <div className="mt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">
            The largest cell is usually low complexity and 1–30 days. High-complexity issues cluster in longer buckets, but the high tier is sparsely populated.
          </div>
        </ChartCard>

        <ChartCard title="Tier mix within issue types" description="Stacked tier composition for the ten most common typed categories. Untyped issues are excluded.">
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tierTypeRows} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 4 }}>
                <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
                <XAxis type="number" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatCompact(value)} />
                <YAxis type="category" dataKey="type" width={116} tick={{ fill: 'var(--chart-tick)', fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: string) => titleCase(value)} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="low" name="Low" stackId="tier" fill={TIER_COLORS.low} />
                <Bar dataKey="medium" name="Medium" stackId="tier" fill={TIER_COLORS.medium} />
                <Bar dataKey="high" name="High" stackId="tier" fill={TIER_COLORS.high} radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Types with at least 30 issues in scope. Tier composition differs by type, which is one reason type and complexity are confounded.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Parallel coordinates" description="Each line is a closed issue, colored by tier. Axes show complexity, labels, domains, body size, comments, and resolution. Useful for spotting multivariate structure.">
          <ParallelCoordinates axes={parallelAxes} rows={parallelRows} height={360} maxRows={220} />
          <div className="mt-2 flex flex-wrap gap-4 text-[10px] text-[var(--text-muted)]">
            {(['low', 'medium', 'high'] as const).map((tier) => (
              <span key={tier} className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4" style={{ background: TIER_COLORS[tier] }} />
                {tier}
              </span>
            ))}
          </div>
        </ChartCard>

        <ChartCard title="Correlation with resolution" description="Spearman rank correlation of structural signals with days-to-close, among closed issues. Rank correlation reduces sensitivity to extreme resolution times.">
          <div className="space-y-2 pt-1">
            {componentCorrelations.map((item) => (
              <div key={item.key}>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--text-muted)]">{item.label}</span>
                  <span className="font-semibold tabular-nums">{item.rho == null ? '—' : item.rho.toFixed(2)}</span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-[var(--surface-muted)]">
                  <div className="h-full rounded-full" style={{ width: `${Math.abs(item.rho ?? 0) * 100}%`, background: (item.rho ?? 0) >= 0 ? PALETTE.indigo : PALETTE.rose }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">
            Absolute value shown. Positive correlations mean the signal rises with resolution time. These are marginal associations, not causal effects.
          </div>
        </ChartCard>
      </div>
    </div>
  )
}
