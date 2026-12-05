import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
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
import { Crown, MessageSquare, Search, Users, UserCheck, Waves } from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Card, ChartCard, KpiCard, ProgressBar, SampleWarning, SegmentedControl } from '../components/ui'
import { AXIS_PROPS, ChartTooltip, GRID_PROPS } from '../components/charts/ChartKit'
import {
  associationStats,
  authorPareto,
  authorStats,
  computeKpis,
  monthlyUniqueAuthors,
} from '../lib/analytics'
import { PALETTE, colorFor } from '../lib/colors'
import { formatCompact, formatDays, formatNumber, formatPct, titleCase } from '../lib/format'
import { useApp } from '../state/app'

type SortKey = 'n' | 'medianResolution' | 'avgComments' | 'avgReactions'

export function Contributors() {
  const { filtered, setFilter, filters, activeFilterCount } = useApp()
  const kpis = computeKpis(filtered)
  const [sortKey, setSortKey] = useState<SortKey>('n')
  const [search, setSearch] = useState('')

  const pareto = useMemo(() => authorPareto(filtered), [filtered])
  const monthlyAuthors = useMemo(() => monthlyUniqueAuthors(filtered), [filtered])
  const authors = useMemo(() => authorStats(filtered, 400), [filtered])
  const associations = useMemo(() => associationStats(filtered), [filtered])

  const sortedAuthors = useMemo(() => {
    const list = [...authors]
    list.sort((a, b) => {
      if (sortKey === 'n') return b.n - a.n
      return (b[sortKey] ?? 0) - (a[sortKey] ?? 0)
    })
    if (search) {
      return list.filter((author) => author.author.toLowerCase().includes(search.toLowerCase()))
    }
    return list.slice(0, 60)
  }, [authors, sortKey, search])

  const distribution = useMemo(() => {
    const counts = new Map<string, number>()
    for (const author of authors) {
      const key = author.n === 1 ? '1' : author.n <= 2 ? '2' : author.n <= 5 ? '3–5' : author.n <= 10 ? '6–10' : author.n <= 20 ? '11–20' : author.n <= 50 ? '21–50' : '51+'
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const order = ['1', '2', '3–5', '6–10', '11–20', '21–50', '51+']
    return order.map((key) => ({ key, authors: counts.get(key) ?? 0 }))
  }, [authors])

  const scatterData = useMemo(
    () =>
      authors
        .filter((author) => author.n >= 5 && author.medianResolution != null)
        .slice(0, 90)
        .map((author) => ({
          author: author.author,
          x: author.n,
          y: author.medianResolution ?? 0,
          z: Math.max(1, author.avgComments ?? 0),
          association: author.association,
        })),
    [authors],
  )

  const top10Concentration = pareto.top10
  const singleIssueAuthors = authors.filter((author) => author.n === 1).length
  const paretoCurve = pareto.curve.slice(0, 120)
  const monthly = monthlyAuthors.slice(-60)

  return (
    <div>
      <PageHeader
        eyebrow="Contributors"
        title="Who creates the issues, and how concentrated is intake?"
        description="Author-level volume, concentration, engagement, and association. Issue volume is not a measure of contributor quality or output; it reflects who files reports, not who fixes them."
        actions={
          <>
            <Badge tone="slate">{formatNumber(kpis.contributors)} authors in scope</Badge>
            {filters.authorQuery ? (
              <button type="button" className="btn h-8" onClick={() => setFilter('authorQuery', '')}>
                Clear author filter
              </button>
            ) : null}
            {activeFilterCount ? <Badge tone="indigo">{activeFilterCount} filters</Badge> : null}
          </>
        }
      />

      {filtered.length < 30 ? <div className="mb-4"><SampleWarning n={filtered.length} /></div> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Unique authors" value={formatNumber(kpis.contributors)} hint={`${formatNumber(filtered.length / Math.max(1, kpis.contributors), 1)} issues per author on average`} icon={Users} tone="indigo" />
        <KpiCard label="Top 1% share" value={formatPct(pareto.top1 * 100)} hint={`${formatNumber(Math.max(1, Math.ceil(pareto.authors * 0.01)))} authors account for this share`} icon={Crown} tone="amber" />
        <KpiCard label="Top 10% share" value={formatPct(pareto.top10 * 100)} hint={`${formatNumber(Math.max(1, Math.ceil(pareto.authors * 0.1)))} authors`} icon={Waves} tone="sky" />
        <KpiCard label="Gini coefficient" value={formatNumber(pareto.gini, 2)} hint="0 = equal issue counts, 1 = all issues by one author" icon={UserCheck} tone="teal" />
        <KpiCard label="Single-issue authors" value={formatNumber(singleIssueAuthors)} hint={`${formatPct((singleIssueAuthors / Math.max(1, pareto.authors)) * 100)} of authors in the visible leaderboard`} icon={Users} tone="slate" />
        <KpiCard label="Median comments" value={formatNumber(kpis.medianComments, 1)} hint={`Mean ${formatNumber(kpis.avgComments, 2)} comments per issue`} icon={MessageSquare} tone="rose" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Author concentration curve"
          description="Cumulative share of issues as authors are ranked from highest to lowest volume. A steep curve means intake is concentrated."
          footer="The first 120 authors are shown for legibility. The top 1% and top 10% shares use all authors in scope."
        >
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={paretoCurve} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
                <defs>
                  <linearGradient id="paretoFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={PALETTE.indigo} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={PALETTE.indigo} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis
                  dataKey="share"
                  tick={AXIS_PROPS.tick}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value: number) => formatPct(value * 100, 0)}
                  label={{ value: 'Share of authors (ranked by volume)', position: 'insideBottom', offset: -2, fontSize: 9, fill: 'var(--chart-tick)' }}
                />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatPct(value * 100, 0)} />
                <Tooltip
                  content={
                    <ChartTooltip
                      formatter={(value) => formatPct(Number(value) * 100)}
                      labelFormatter={(label) => `Author share ${formatPct(Number(label) * 100)}`}
                    />
                  }
                />
                <Area type="monotone" dataKey="cumulative" name="Cumulative issue share" stroke={PALETTE.indigo} strokeWidth={2.5} fill="url(#paretoFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap gap-4 text-[10px] text-[var(--text-muted)]">
            <span>Top 1%: <strong className="text-[var(--text)]">{formatPct(pareto.top1 * 100)}</strong></span>
            <span>Top 5%: <strong className="text-[var(--text)]">{formatPct(pareto.top5 * 100)}</strong></span>
            <span>Top 10%: <strong className="text-[var(--text)]">{formatPct(pareto.top10 * 100)}</strong></span>
          </div>
        </ChartCard>

        <ChartCard title="Unique authors per month" description="Distinct authors creating at least one issue in each month. This is participation breadth, not contributor retention.">
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthly} margin={{ top: 8, right: 8, left: -22, bottom: 4 }}>
                <defs>
                  <linearGradient id="authorFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={PALETTE.teal} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={PALETTE.teal} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="month" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} interval={Math.max(1, Math.ceil(monthly.length / 7))} tickFormatter={(value: string) => value.slice(0, 4)} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} authors`} />} />
                <Area type="monotone" dataKey="authors" name="Unique authors" stroke={PALETTE.teal} strokeWidth={2} fill="url(#authorFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Recent months may be affected by the partial 2026 snapshot and the February 2024 migration batch.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard title="Authors by issue count" description="How many authors fall into each issue-volume bucket. Most contributors file very few issues.">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distribution} margin={{ top: 8, right: 8, left: -22, bottom: 26 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="key" tick={{ fill: 'var(--chart-tick)', fontSize: 9 }} axisLine={false} tickLine={false} label={{ value: 'Issues per author', position: 'insideBottom', offset: -14, fontSize: 9, fill: 'var(--chart-tick)' }} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} authors`} />} />
                <Bar dataKey="authors" name="Authors" radius={[3, 3, 0, 0]}>
                  {distribution.map((entry, index) => (
                    <Cell key={entry.key} fill={colorFor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Computed on the top 400 authors by volume, so very long tails are not fully represented.</div>
        </ChartCard>

        <ChartCard className="xl:col-span-2" title="Volume vs. typical resolution" description="Top 90 authors with at least 5 closed issues. Bubble size reflects average comments. This is descriptive and confounded by issue type and age.">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: -14, bottom: 14 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Issues"
                  tick={AXIS_PROPS.tick}
                  axisLine={false}
                  tickLine={false}
                  scale="log"
                  domain={['auto', 'auto']}
                  tickFormatter={(value: number) => formatCompact(value)}
                />
                <YAxis type="number" dataKey="y" name="Median resolution" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatDays(value, 0)} />
                <ZAxis type="number" dataKey="z" range={[20, 300]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={
                    <ChartTooltip
                      formatter={(value, name) => (name === 'Median resolution' ? formatDays(Number(value)) : name === 'Issues' ? formatNumber(Number(value)) : formatNumber(Number(value), 1))}
                    />
                  }
                />
                <Scatter data={scatterData} name="Authors" fill={PALETTE.indigo} fillOpacity={0.5} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Log x-axis. Hover a point for the author and exact values. High-volume authors do not systematically show faster or slower medians.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-col gap-2 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-sm font-semibold">Author leaderboard</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Click a row to filter the workspace by that author. Search matches any author, not just the visible rows.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find author…" className="input h-8 w-40 pl-8" />
              </div>
              <SegmentedControl
                size="xs"
                value={sortKey}
                onChange={setSortKey}
                options={[
                  { value: 'n', label: 'Volume' },
                  { value: 'medianResolution', label: 'Median' },
                  { value: 'avgComments', label: 'Comments' },
                  { value: 'avgReactions', label: 'Reactions' },
                ]}
              />
            </div>
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0" style={{ background: 'var(--surface)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <th className="table-head">#</th>
                  <th className="table-head">Author</th>
                  <th className="table-head">Association</th>
                  <th className="table-head text-right">Issues</th>
                  <th className="table-head text-right">Share</th>
                  <th className="table-head text-right">Open</th>
                  <th className="table-head text-right">Median</th>
                  <th className="table-head text-right">Comments</th>
                  <th className="table-head text-right">Reactions</th>
                </tr>
              </thead>
              <tbody>
                {sortedAuthors.map((author, index) => (
                  <tr
                    key={author.author}
                    className="cursor-pointer border-b transition-colors last:border-0 hover:bg-[var(--surface-muted)]"
                    style={{ borderColor: 'var(--border)' }}
                    onClick={() => setFilter('authorQuery', author.author)}
                    title={`Filter by ${author.author}`}
                  >
                    <td className="table-cell text-[var(--text-muted)]">{index + 1}</td>
                    <td className="table-cell max-w-[180px] truncate font-medium">{author.author}</td>
                    <td className="table-cell text-[10px] text-[var(--text-muted)]">{author.association}</td>
                    <td className="table-cell text-right font-semibold tabular-nums">{formatNumber(author.n)}</td>
                    <td className="table-cell text-right tabular-nums">{formatPct((author.share ?? 0) * 100)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(author.open)}</td>
                    <td className="table-cell text-right tabular-nums">{formatDays(author.medianResolution)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(author.avgComments, 1)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(author.avgReactions, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!sortedAuthors.length ? <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">No authors match the search.</div> : null}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <UserCheck size={15} className="text-teal-600" />
            <h3 className="text-sm font-semibold">Association mix</h3>
          </div>
          <div className="mt-3 space-y-2.5">
            {associations.map((entry, index) => (
              <div key={entry.key}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                    <span className="h-2 w-2 rounded-full" style={{ background: colorFor(index) }} />
                    {entry.key}
                  </span>
                  <span className="font-semibold">{formatNumber(entry.n)} · {formatPct((entry.share ?? 0) * 100)}</span>
                </div>
                <ProgressBar value={(entry.share ?? 0) * 100} tone={index === 0 ? 'indigo' : 'teal'} className="mt-1" />
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl border p-3 text-[10px] leading-relaxed text-[var(--text-muted)]" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
            <strong className="text-[var(--text)]">Interpretation guardrail.</strong> NONE and CONTRIBUTOR dominate by design: most issue authors are community members. Use this as context, not as a performance ranking.
          </div>
          <div className="mt-3 space-y-1.5 text-[10px] text-[var(--text-muted)]">
            <div className="flex justify-between"><span>Authors in scope</span><span className="font-semibold text-[var(--text)]">{formatNumber(pareto.authors)}</span></div>
            <div className="flex justify-between"><span>Issues in scope</span><span className="font-semibold text-[var(--text)]">{formatNumber(filtered.length)}</span></div>
            <div className="flex justify-between"><span>Median issues / author</span><span className="font-semibold text-[var(--text)]">{formatNumber(filtered.length / Math.max(1, pareto.authors), 2)}</span></div>
          </div>
        </Card>
      </div>
    </div>
  )
}
