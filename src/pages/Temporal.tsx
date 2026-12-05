import { useMemo } from 'react'
import {
  Activity,
  CalendarClock,
  CalendarRange,
  CircleDot,
  Clock3,
  GitCommitHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { PageHeader } from '../components/Layout'
import { Badge, Card, ChartCard, KpiCard, SampleWarning, StatRow } from '../components/ui'
import { AXIS_PROPS, ChartTooltip, GRID_PROPS, HeatmapGrid, LegendDot } from '../components/charts/ChartKit'
import {
  computeKpis,
  dailyAnomalies,
  dayOfWeekStats,
  monthHeatmap,
  monthOfYearStats,
  monthlyFlow,
  yearCohorts,
} from '../lib/analytics'
import { PALETTE } from '../lib/colors'
import { formatCompact, formatDate, formatDays, formatNumber, formatPct } from '../lib/format'
import { useApp } from '../state/app'

export function Temporal() {
  const { filtered, data, filters, activeFilterCount } = useApp()
  const kpis = computeKpis(filtered)
  const flow = monthlyFlow(filtered, data.snapshot)
  const cohorts = yearCohorts(filtered)
  const heatmap = monthHeatmap(filtered)
  const dayOfWeek = dayOfWeekStats(filtered)
  const monthOfYear = monthOfYearStats(filtered)
  const anomalies = dailyAnomalies(filtered)

  const years = useMemo(() => [...new Set(heatmap.map((cell) => cell.year))].sort(), [heatmap])
  const heatValues = years.map((year) => Array.from({ length: 12 }, (_, month) => heatmap.find((cell) => cell.year === year && cell.month === month + 1)?.count ?? 0))
  const yearlyFlow = useMemo(() => {
    const map = new Map<number, { created: number; closed: number }>()
    for (const row of filtered) {
      const created = map.get(row.created_year) ?? { created: 0, closed: 0 }
      created.created += 1
      map.set(row.created_year, created)
      if (row.closed_year) {
        const closed = map.get(row.closed_year) ?? { created: 0, closed: 0 }
        closed.closed += 1
        map.set(row.closed_year, closed)
      }
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([year, value]) => ({ year, ...value, net: value.created - value.closed }))
  }, [filtered])

  const createdTotal = flow.reduce((sum, point) => sum + point.created, 0)
  const closedTotal = flow.reduce((sum, point) => sum + point.closed, 0)
  const busiest = [...flow].sort((a, b) => b.created - a.created)[0]
  const latest = flow[flow.length - 1]
  const recent12 = flow.slice(-12)
  const prior12 = flow.slice(-24, -12)
  const recentAvg = recent12.reduce((sum, point) => sum + point.created, 0) / Math.max(1, recent12.length)
  const priorAvg = prior12.reduce((sum, point) => sum + point.created, 0) / Math.max(1, prior12.length)
  const migration = data.quality.migrationEvent
  const tickEvery = Math.max(1, Math.ceil(flow.length / 10))
  const monthly = flow

  return (
    <div>
      <PageHeader
        eyebrow="Temporal Analysis"
        title="How issue activity evolves over time"
        description={`Creation and closure events from ${data.quality.dateIntegrity.minCreated.slice(0, 10)} to ${data.snapshot}. The global date filter applies to issue creation date; closure charts use closure date and are therefore not the same population.`}
        actions={
          <>
            <Badge tone="slate">{formatNumber(filtered.length)} issues in scope</Badge>
            {activeFilterCount ? <Badge tone="indigo">{activeFilterCount} active filters</Badge> : null}
          </>
        }
      />

      {filtered.length < 30 ? <div className="mb-4"><SampleWarning n={filtered.length} /></div> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Created in scope" value={formatNumber(createdTotal)} hint="Issues whose creation date is inside the filtered range" icon={CalendarRange} tone="indigo" />
        <KpiCard label="Closures observed" value={formatNumber(closedTotal)} hint="Closure events in the reconstructed monthly timeline" icon={CalendarClock} tone="teal" />
        <KpiCard label="Net flow" value={formatNumber(createdTotal - closedTotal, 0)} hint={createdTotal >= closedTotal ? 'Intake exceeded closures' : 'Closures exceeded intake'} icon={createdTotal >= closedTotal ? TrendingUp : TrendingDown} tone={createdTotal >= closedTotal ? 'amber' : 'teal'} />
        <KpiCard label="Open today" value={formatNumber(kpis.open)} hint={`Median open age ${formatDays(kpis.medianOpenAge)}`} icon={CircleDot} tone="rose" />
        <KpiCard label="Median resolution" value={formatDays(kpis.medianResolution)} hint="Closed issues only; right-censored" icon={Clock3} tone="amber" />
        <KpiCard label="Busiest month" value={busiest ? busiest.month : '—'} hint={busiest ? `${formatNumber(busiest.created)} created` : undefined} icon={Activity} tone="sky" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Monthly creation vs. closure"
          description="Bars show monthly created and closed counts. The line is net flow. Click a month to apply that month as a date filter."
          action={<Badge tone="slate">{formatNumber(flow.length)} months</Badge>}
        >
          <div className="h-[330px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthly} margin={{ top: 8, right: 10, left: -20, bottom: 4 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="month" tick={AXIS_PROPS.tick} axisLine={AXIS_PROPS.axisLine} tickLine={false} interval={tickEvery} tickFormatter={(value: string) => value.slice(0, 4)} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => formatNumber(Number(value))} />} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <ReferenceLine y={0} stroke="var(--chart-grid)" />
                <Bar dataKey="created" name="Created" fill={PALETTE.indigo} fillOpacity={0.82} radius={[2, 2, 0, 0]} />
                <Bar dataKey="closed" name="Closed" fill={PALETTE.teal} fillOpacity={0.82} radius={[2, 2, 0, 0]} />
                <Line type="monotone" dataKey="net" name="Net flow" stroke={PALETTE.amber} strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap gap-4">
            <LegendDot color={PALETTE.indigo} label="Created" value={formatNumber(createdTotal)} />
            <LegendDot color={PALETTE.teal} label="Closed" value={formatNumber(closedTotal)} />
            <LegendDot color={PALETTE.amber} label="Net" value={formatNumber(createdTotal - closedTotal)} />
          </div>
        </ChartCard>

        <ChartCard title="Reconstructed open backlog" description="Cumulative creation minus cumulative closure. This approximation assumes the extract contains every issue created and every observed closure.">
          <div className="h-[330px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthly} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}>
                <defs>
                  <linearGradient id="backlogFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={PALETTE.amber} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={PALETTE.amber} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="month" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} interval={tickEvery} tickFormatter={(value: string) => value.slice(0, 4)} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => formatNumber(Number(value))} />} />
                <Area type="monotone" dataKey="backlog" name="Reconstructed backlog" stroke={PALETTE.amber} strokeWidth={2} fill="url(#backlogFill)" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">
            Peak reconstructed backlog: {formatNumber(Math.max(...monthly.map((point) => point.backlog)))}. Latest: {formatNumber(latest?.backlog ?? 0)}. This is not the same as “open today” because the latter is read directly from the state field.
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard title="Year cohorts: closure composition" description="Issues created in each year, split by current state. Recent cohorts are right-censored: they have had less time to close.">
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={cohorts} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="year" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value, name) => (name === 'Closure rate' ? formatPct(Number(value)) : formatNumber(Number(value)))} />} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="closed" name="Closed" stackId="state" fill={PALETTE.indigo} radius={[0, 0, 0, 0]} />
                <Bar dataKey="open" name="Open" stackId="state" fill={PALETTE.amber} radius={[3, 3, 0, 0]} />
                <Line type="monotone" dataKey="closureRate" name="Closure rate" yAxisId="right" stroke={PALETTE.teal} strokeWidth={2} dot={false} />
                <YAxis yAxisId="right" orientation="right" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => `${Math.round(value * 100)}%`} domain={[0, 1]} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">
            Current open share: 2024 {formatPct((cohorts.find((row) => row.year === 2024)?.openShare ?? 0) * 100)} · 2025 {formatPct((cohorts.find((row) => row.year === 2025)?.openShare ?? 0) * 100)} · 2026 {formatPct((cohorts.find((row) => row.year === 2026)?.openShare ?? 0) * 100)}.
          </div>
        </ChartCard>

        <ChartCard title="Resolution time evolution" description="Median resolution by closure month, with the interquartile range. Only issues closed in that month are included.">
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthly.filter((point) => point.medianResolution != null)} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="month" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} interval={Math.max(1, Math.ceil(monthly.length / 8))} tickFormatter={(value: string) => value.slice(0, 4)} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatDays(value, 0)} />
                <Tooltip content={<ChartTooltip formatter={(value, name) => (name === 'Median resolution' ? formatDays(Number(value)) : formatDays(Number(value)))} />} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Line type="monotone" dataKey="p75" name="p75" stroke={PALETTE.slateLight} strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
                <Line type="monotone" dataKey="medianResolution" name="Median resolution" stroke={PALETTE.indigo} strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="p25" name="p25" stroke={PALETTE.slateLight} strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Recent closure months mix long-lived older issues with quick new closures; monthly medians are descriptive, not a service-level target.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Year × month creation heatmap"
          description="Darker cells indicate more issues created. The 2024-02 cell contains a documented migration batch of 310 issues."
        >
          <HeatmapGrid
            rows={years.map(String)}
            columns={['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']}
            values={heatValues}
            format={(value) => (value ? String(value) : '')}
            color={PALETTE.indigo}
            rowWidth={42}
          />
          <div className="mt-2 flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
            <span>Low</span>
            <div className="h-2 w-24 rounded-full" style={{ background: 'linear-gradient(90deg, rgba(79,70,229,0.08), rgba(79,70,229,0.85))' }} />
            <span>High</span>
            <span className="ml-auto">Max cell: {formatNumber(Math.max(...heatValues.flat()))}</span>
          </div>
        </ChartCard>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <CalendarRange size={15} className="text-indigo-600" />
            <h3 className="text-sm font-semibold">Activity anomaly: migrated discussions</h3>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
            On {formatDate(migration.date)}, {formatNumber(migration.issues)} issues were created in a single day. {formatNumber(migration.topAuthorIssues)} came from one author and {formatNumber(migration.migratedDiscussionLabels)} carry the <code className="rounded bg-[var(--surface-muted)] px-1 font-mono text-[10px]">migrated-discussions</code> label.
          </p>
          <div className="mt-3 space-y-1">
            <StatRow label="Issues that day" value={formatNumber(migration.issues)} />
            <StatRow label="Distinct authors" value={formatNumber(migration.authors)} />
            <StatRow label="Top author" value={`${migration.topAuthor ?? '—'} (${formatNumber(migration.topAuthorIssues)})`} />
            <StatRow label="Feature requests" value={formatNumber(migration.featureRequests)} />
          </div>
          <div className="mt-3 rounded-xl border p-2.5 text-[10px] leading-relaxed text-[var(--text-muted)]" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
            This is a data-generation event, not an organic surge. Interpret February 2024 and 2024 annual totals with that caveat.
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard title="Day-of-week creation" description="Creation counts by weekday, with median resolution for closed issues. Weekend work is relatively rare.">
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dayOfWeek} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="day" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => formatNumber(Number(value))} />} />
                <Bar dataKey="created" name="Created" fill={PALETTE.sky} radius={[3, 3, 0, 0]} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Month-of-year seasonality" description="Aggregate creation by calendar month across all years. Composition changes over time, so treat this as descriptive.">
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthOfYear} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="month" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => formatNumber(Number(value))} />} />
                <Bar dataKey="created" name="Created" fill={PALETTE.violet} radius={[3, 3, 0, 0]} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Daily creation anomalies" description="Days with creation counts at least 4 standard deviations above the mean. These deserve source verification, not automatic interpretation.">
          <div className="max-h-[250px] overflow-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <th className="table-head">Date</th>
                  <th className="table-head text-right">Issues</th>
                  <th className="table-head text-right">z-score</th>
                </tr>
              </thead>
              <tbody>
                {anomalies.map((anomaly) => (
                  <tr key={anomaly.date} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <td className="table-cell">{formatDate(anomaly.date)}</td>
                    <td className="table-cell text-right font-semibold">{formatNumber(anomaly.count)}</td>
                    <td className="table-cell text-right">{anomaly.z.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard title="Created vs closed by calendar year" description="Created counts use creation year; closed counts use closure year. They are event counts, not cohort closure.">
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={yearlyFlow} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="year" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => formatNumber(Number(value))} />} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="created" name="Created" fill={PALETTE.indigo} radius={[2, 2, 0, 0]} />
                <Bar dataKey="closed" name="Closed" fill={PALETTE.teal} radius={[2, 2, 0, 0]} />
                <Line type="monotone" dataKey="net" name="Net" stroke={PALETTE.amber} strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Cohort table" description="Closure status by creation year, with median resolution among closed issues. Recent years are censored.">
          <div className="max-h-[280px] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0" style={{ background: 'var(--surface)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <th className="table-head">Year</th>
                  <th className="table-head text-right">Created</th>
                  <th className="table-head text-right">Open</th>
                  <th className="table-head text-right">Open %</th>
                  <th className="table-head text-right">Median</th>
                  <th className="table-head text-right">Avg cx</th>
                </tr>
              </thead>
              <tbody>
                {cohorts.map((cohort) => (
                  <tr key={cohort.year} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <td className="table-cell font-semibold">{cohort.year}</td>
                    <td className="table-cell text-right">{formatNumber(cohort.n)}</td>
                    <td className="table-cell text-right">{formatNumber(cohort.open)}</td>
                    <td className="table-cell text-right">{formatPct((cohort.openShare ?? 0) * 100)}</td>
                    <td className="table-cell text-right">{formatDays(cohort.medianResolution)}</td>
                    <td className="table-cell text-right">{formatNumber(cohort.avgComplexity, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      </div>
    </div>
  )
}
