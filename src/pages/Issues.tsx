import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { Filter, Layers3, Percent, Tag, Tags, Timer } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Card, ChartCard, KpiCard, ProgressBar, SampleWarning, SegmentedControl } from '../components/ui'
import { AXIS_PROPS, ChartTooltip, GRID_PROPS, LegendDot } from '../components/charts/ChartKit'
import {
  associationStats,
  computeKpis,
  groupStats,
  labelTokenStats,
  priorityStats,
  resolutionBoxByType,
  typeComboStats,
  typeStats,
} from '../lib/analytics'
import { PALETTE, colorFor, typeColor } from '../lib/colors'
import { formatCompact, formatDays, formatNumber, formatPct, titleCase } from '../lib/format'
import { useApp } from '../state/app'

type Metric = 'n' | 'closureRate' | 'medianResolution'

const METRIC_LABEL: Record<Metric, string> = {
  n: 'Issue count',
  closureRate: 'Closure rate',
  medianResolution: 'Median resolution',
}

export function Issues() {
  const { filtered, filters, setFilter, toggleFilter, activeFilterCount } = useApp()
  const [metric, setMetric] = useState<Metric>('n')
  const kpis = computeKpis(filtered)
  const types = useMemo(() => typeStats(filtered), [filtered])
  const priorities = useMemo(() => priorityStats(filtered), [filtered])
  const associations = useMemo(() => associationStats(filtered), [filtered])
  const labels = useMemo(() => labelTokenStats(filtered, 22), [filtered])
  const combos = useMemo(() => typeComboStats(filtered, 14), [filtered])
  const labelCount = useMemo(
    () =>
      groupStats(filtered, (row) =>
        row.n_labels === 0 ? 'No labels' : row.n_labels <= 2 ? '1–2 labels' : row.n_labels <= 5 ? '3–5 labels' : '6+ labels',
      ).sort((a, b) => {
        const order = ['No labels', '1–2 labels', '3–5 labels', '6+ labels']
        return order.indexOf(a.key) - order.indexOf(b.key)
      }),
    [filtered],
  )
  const boxes = useMemo(() => resolutionBoxByType(filtered, 40), [filtered])

  const typed = filtered.filter((row) => row.primary_type !== 'Untyped')
  const openTyped = typed.filter((row) => row.state === 'open')
  const bugCount = filtered.filter((row) => row.primary_type === 'bug').length
  const featureCount = filtered.filter((row) => row.primary_type === 'feature-request').length
  const prioritized = filtered.filter((row) => row.primary_priority !== 'No priority')

  const typeChartData = types.slice(0, 12).map((group) => ({
    ...group,
    label: titleCase(group.key),
  }))

  const metricValue = (group: { n: number; closureRate: number | null; medianResolution: number | null }) => {
    if (metric === 'closureRate') return (group.closureRate ?? 0) * 100
    if (metric === 'medianResolution') return group.medianResolution ?? 0
    return group.n
  }
  const metricFormat = (value: number) => {
    if (metric === 'closureRate') return formatPct(value)
    if (metric === 'medianResolution') return formatDays(value)
    return formatNumber(value)
  }

  return (
    <div>
      <PageHeader
        eyebrow="Issues & Classification"
        title="What kinds of issues are being filed?"
        description="Classification coverage, type and priority mix, label usage, and how resolution differs between categories. Type is missing for roughly half of the dataset, so every type comparison is on a selected subset."
        actions={
          <>
            <Badge tone="slate">{formatNumber(filtered.length)} in scope</Badge>
            {activeFilterCount ? <Badge tone="indigo">{activeFilterCount} filters</Badge> : null}
            {filters.types.length ? (
              <button type="button" className="btn h-8" onClick={() => setFilter('types', [])}>
                Clear type filter
              </button>
            ) : null}
          </>
        }
      />

      {filtered.length < 30 ? <div className="mb-4"><SampleWarning n={filtered.length} /></div> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Typed issues" value={formatNumber(typed.length)} hint={`${formatPct(100 - (kpis.untypedPct ?? 0) * 100)} of scope · ${formatNumber(filtered.length - typed.length)} untyped`} icon={Tag} tone="indigo" />
        <KpiCard label="Bugs" value={formatNumber(bugCount)} hint={`${formatPct((bugCount / Math.max(1, filtered.length)) * 100)} of issues · ${formatNumber(filtered.filter((row) => row.primary_type === 'bug' && row.state === 'open').length)} open`} icon={Layers3} tone="rose" />
        <KpiCard label="Feature requests" value={formatNumber(featureCount)} hint={`${formatPct((featureCount / Math.max(1, filtered.length)) * 100)} of issues`} icon={Layers3} tone="indigo" />
        <KpiCard label="Open typed issues" value={formatNumber(openTyped.length)} hint={`${formatPct((openTyped.length / Math.max(1, typed.length)) * 100)} of typed issues are open`} icon={Filter} tone="amber" />
        <KpiCard label="Priority coverage" value={formatPct((kpis.priorityCoverage ?? 0) * 100)} hint={`${formatNumber(prioritized.length)} issues carry a priority label`} icon={Percent} tone="sky" />
        <KpiCard label="Avg labels" value={formatNumber(filtered.reduce((sum, row) => sum + row.n_labels, 0) / Math.max(1, filtered.length), 1)} hint="Mean labels per issue; labels accumulate during triage" icon={Tags} tone="teal" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Type mix and outcome"
          description="Primary type token, top 12. Untyped is a missing-data bucket. Click a bar to add that type to the global filter."
          action={
            <SegmentedControl
              value={metric}
              onChange={setMetric}
              options={[
                { value: 'n', label: 'Count' },
                { value: 'closureRate', label: 'Closure' },
                { value: 'medianResolution', label: 'Median' },
              ]}
            />
          }
          footer="Closure rate is closed ÷ all issues of that type. Median resolution is computed only among closed issues and ignores open work."
        >
          <div className="h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={typeChartData} layout="vertical" margin={{ top: 4, right: 22, left: 10, bottom: 4 }}>
                <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
                <XAxis type="number" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={metricFormat} />
                <YAxis type="category" dataKey="label" width={118} tick={{ fill: 'var(--chart-tick)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  content={
                    <ChartTooltip
                      formatter={(value) => metricFormat(Number(value))}
                      labelFormatter={(label) => String(label)}
                    />
                  }
                />
                <Bar
                  dataKey={(row: { n: number; closureRate: number | null; medianResolution: number | null }) => metricValue(row)}
                  name={METRIC_LABEL[metric]}
                  radius={[0, 4, 4, 0]}
                  onClick={(entry: { payload?: { key?: string } }) => {
                    const key = entry?.payload?.key
                    if (key) toggleFilter('types', key)
                  }}
                >
                  {typeChartData.map((entry, index) => (
                    <Cell key={entry.key} fill={typeColor(entry.key, index)} opacity={filters.types.length && !filters.types.includes(entry.key) ? 0.35 : 1} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Click a bar to filter. The chart re-renders against the filtered population, so the selection is reflected immediately.</div>
        </ChartCard>

        <ChartCard title="Author association" description="Association is GitHub's relationship to the repository at issue creation. It is not a measure of contribution quality.">
          <div className="flex h-[340px] flex-col">
            <div className="min-h-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={associations} dataKey="n" nameKey="key" innerRadius={62} outerRadius={96} paddingAngle={2} stroke="transparent">
                    {associations.map((entry, index) => (
                      <Cell key={entry.key} fill={colorFor(index)} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5">
              {associations.map((entry, index) => (
                <div key={entry.key} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex min-w-0 items-center gap-1.5 text-[var(--text-muted)]">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorFor(index) }} />
                    <span className="truncate">{entry.key}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatNumber(entry.n)} · {formatPct((entry.closureRate ?? 0) * 100)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard title="Priority mix" description="Priority is available for a small minority of issues (93.4% missing in the full dataset). Do not extrapolate this mix to the backlog.">
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={priorities} margin={{ top: 8, right: 8, left: -24, bottom: 34 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="key" tick={{ fill: 'var(--chart-tick)', fontSize: 9 }} angle={-25} textAnchor="end" axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                <Bar
                  dataKey="n"
                  name="Issues"
                  radius={[3, 3, 0, 0]}
                  onClick={(entry: { payload?: { key?: string } }) => {
                    const key = entry?.payload?.key
                    if (key) toggleFilter('priorities', key)
                  }}
                >
                  {priorities.map((entry, index) => (
                    <Cell key={entry.key} fill={entry.key === 'No priority' ? PALETTE.slateLight : colorFor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Click a bar to filter by primary priority.</div>
        </ChartCard>

        <ChartCard title="Most frequent label tokens" description="Top 22 individual label tokens. A label can contain multiple type/area/priority tokens separated by a pipe.">
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={labels} layout="vertical" margin={{ top: 2, right: 16, left: 4, bottom: 2 }}>
                <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
                <XAxis type="number" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="key" width={118} tick={{ fill: 'var(--chart-tick)', fontSize: 8.5 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                <Bar dataKey="n" name="Issues" fill={PALETTE.violet} radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Label count vs. resolution" description="Median resolution by label-count bucket. Label counts grow with triage history and issue age, so this is confounded.">
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={labelCount} margin={{ top: 8, right: 8, left: -20, bottom: 30 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="key" tick={{ fill: 'var(--chart-tick)', fontSize: 9 }} angle={-18} textAnchor="end" axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatDays(value, 0)} />
                <Tooltip content={<ChartTooltip formatter={(value) => formatDays(Number(value))} />} />
                <Bar dataKey="medianResolution" name="Median resolution" radius={[3, 3, 0, 0]}>
                  {labelCount.map((entry, index) => (
                    <Cell key={entry.key} fill={colorFor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Median only among closed issues in each bucket.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard title="Resolution by type (box plot)" description="Types with at least 40 closed issues. Whiskers extend to 1.5 × IQR on a log scale; hover a box for exact quartiles.">
          <div className="flex flex-wrap gap-2">
            {boxes.map((box) => (
              <span key={box.key} className="chip">
                <span className="h-2 w-2 rounded-full" style={{ background: typeColor(box.key) }} />
                {titleCase(box.key)} · {formatDays(box.box?.median)} · n={formatNumber(box.n)}
              </span>
            ))}
          </div>
          <div className="mt-3 space-y-2">
            {boxes.map((box) => {
              const max = Math.max(...boxes.map((entry) => entry.box?.q3 ?? 0), 1)
              return (
                <div key={box.key}>
                  <div className="mb-0.5 flex items-center justify-between text-[10px]">
                    <span className="font-medium">{titleCase(box.key)}</span>
                    <span className="text-[var(--text-muted)]">
                      p25 {formatDays(box.box?.q1)} · median {formatDays(box.box?.median)} · p75 {formatDays(box.box?.q3)}
                    </span>
                  </div>
                  <div className="relative h-2.5 rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="absolute inset-y-0 rounded-full"
                      style={{
                        left: `${((box.box?.q1 ?? 0) / max) * 100}%`,
                        width: `${Math.max(1, (((box.box?.q3 ?? 0) - (box.box?.q1 ?? 0)) / max) * 100)}%`,
                        background: typeColor(box.key),
                        opacity: 0.55,
                      }}
                    />
                    <div
                      className="absolute top-1/2 h-3.5 w-1 -translate-y-1/2 rounded-full"
                      style={{ left: `${((box.box?.median ?? 0) / max) * 100}%`, background: typeColor(box.key) }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
          <div className="mt-2 text-[10px] text-[var(--text-muted)]">Bars show the interquartile range; the marker is the median. Display is clipped at the largest p75 for readability.</div>
        </ChartCard>

        <ChartCard title="Type combinations" description="Raw type-label combinations rather than the first token. Useful for spotting compound categories such as bug + regression.">
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={combos} layout="vertical" margin={{ top: 2, right: 20, left: 4, bottom: 2 }}>
                <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
                <XAxis type="number" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="key" width={150} tick={{ fill: 'var(--chart-tick)', fontSize: 8.5 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                <Bar dataKey="n" name="Issues" fill={PALETTE.sky} radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">“No type labels” is the missing bucket. Compound labels explain part of the gap between 40 primary types and 284 raw combinations.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-sm font-semibold">Classification table</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Type-level volume, closure, and median resolution. Untyped issues are retained as their own row.</p>
            </div>
            <span className="label-caps">{types.length} groups</span>
          </div>
          <div className="max-h-[360px] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0" style={{ background: 'var(--surface)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <th className="table-head">Type</th>
                  <th className="table-head text-right">Issues</th>
                  <th className="table-head text-right">Share</th>
                  <th className="table-head text-right">Open</th>
                  <th className="table-head text-right">Closure</th>
                  <th className="table-head text-right">Median</th>
                  <th className="table-head text-right">Avg cx</th>
                </tr>
              </thead>
              <tbody>
                {types.map((group) => (
                  <tr
                    key={group.key}
                    className="cursor-pointer border-b transition-colors last:border-0 hover:bg-[var(--surface-muted)]"
                    style={{ borderColor: 'var(--border)' }}
                    onClick={() => toggleFilter('types', group.key)}
                    title={`Filter by ${group.label}`}
                  >
                    <td className="table-cell font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: typeColor(group.key) }} />
                        {titleCase(group.key)}
                      </span>
                    </td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(group.n)}</td>
                    <td className="table-cell text-right tabular-nums">{formatPct((group.share ?? 0) * 100)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(group.open)}</td>
                    <td className="table-cell text-right tabular-nums">{formatPct((group.closureRate ?? 0) * 100)}</td>
                    <td className="table-cell text-right tabular-nums">{formatDays(group.medianResolution)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(group.avgComplexity, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Tags size={15} className="text-indigo-600" />
            <h3 className="text-sm font-semibold">Label coverage</h3>
          </div>
          <div className="mt-3 space-y-3">
            {[
              { label: 'Any label', value: (filtered.filter((row) => row.n_labels > 0).length / Math.max(1, filtered.length)) * 100, tone: 'indigo' as const },
              { label: 'Type label', value: 100 - (kpis.untypedPct ?? 0) * 100, tone: 'teal' as const },
              { label: 'Area label', value: (filtered.filter((row) => row.areas).length / Math.max(1, filtered.length)) * 100, tone: 'indigo' as const },
              { label: 'Priority label', value: (kpis.priorityCoverage ?? 0) * 100, tone: 'amber' as const },
              { label: 'Datasource label', value: (filtered.filter((row) => row.datasources).length / Math.max(1, filtered.length)) * 100, tone: 'rose' as const },
            ].map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-muted)]">{item.label}</span>
                  <span className="font-semibold">{formatPct(item.value)}</span>
                </div>
                <ProgressBar value={item.value} tone={item.tone} className="mt-1.5" />
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl border p-3 text-[10px] leading-relaxed text-[var(--text-muted)]" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
            <strong className="text-[var(--text)]">Coverage is structural.</strong> Missing type, area, and priority labels are not random. Type-based comparisons describe the labeled subset and may not generalize to the whole backlog.
          </div>
        </Card>
      </div>
    </div>
  )
}
