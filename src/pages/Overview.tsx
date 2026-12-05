import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  CircleDot,
  Gauge,
  GitFork,
  Globe2,
  Layers3,
  ListChecks,
  ShieldCheck,
  Timer,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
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
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { computeKpis, domainStats, logResolutionDistribution, monthlyFlow, tierStats, typeStats } from '../lib/analytics'
import { formatCompact, formatDays, formatNumber, formatPct, titleCase } from '../lib/format'
import { PALETTE, TIER_COLORS, typeColor } from '../lib/colors'
import { generateInsights } from '../lib/insights'
import { useApp } from '../state/app'
import { Badge, Card, ChartCard, KpiCard, ProgressBar, SampleWarning } from '../components/ui'
import { PageHeader } from '../components/Layout'
import { AXIS_PROPS, ChartTooltip, GRID_PROPS, LegendDot } from '../components/charts/ChartKit'

export function Overview() {
  const { filtered, data, filters, setFilter, toggleFilter, activeFilterCount } = useApp()
  const kpis = computeKpis(filtered)
  const flow = monthlyFlow(filtered, data.snapshot)
  const types = typeStats(filtered)
  const tiers = tierStats(filtered)
  const domains = domainStats(filtered).slice(0, 9)
  const resolutionBins = logResolutionDistribution(filtered, 22)
  const findings = generateInsights(filtered, data.snapshot, data.subissues).slice(0, 3)
  const monthly = flow.slice(-48)
  const tickEvery = Math.max(1, Math.ceil(monthly.length / 8))

  return (
    <div>
      <PageHeader
        eyebrow="Executive Overview"
        title="Issue intelligence at a glance"
        description={`A current-state view of ${formatNumber(data.meta.counts.issues)} Grafana GitHub issues, created between ${data.quality.dateIntegrity.minCreated.slice(0, 10)} and ${data.snapshot}. ${activeFilterCount ? 'All figures reflect the active filters.' : 'No filters are active; figures cover the full extract.'}`}
        actions={
          <>
            <Badge tone="teal">
              <ShieldCheck size={11} className="mr-1" /> {data.validation.passedItems}/{data.validation.totalItems} summary checks
            </Badge>
            <Badge tone="slate">Snapshot {data.snapshot}</Badge>
          </>
        }
      />

      {filtered.length < 30 ? <div className="mb-4"><SampleWarning n={filtered.length}>Findings are suppressed below 30 records; descriptive charts remain visible.</SampleWarning></div> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Total issues" value={formatNumber(kpis.total)} hint={`${formatNumber(kpis.closed)} closed · ${formatNumber(kpis.open)} open`} icon={Layers3} tone="indigo" />
        <KpiCard label="Closure rate" value={formatPct((kpis.closureRate ?? 0) * 100)} hint="Closed ÷ all issues in scope" icon={CheckCircle2} tone="teal" />
        <KpiCard label="Median resolution" value={formatDays(kpis.medianResolution)} hint={`Mean ${formatDays(kpis.meanResolution)} · p90 ${formatDays(kpis.p90Resolution)}`} icon={Timer} tone="amber" />
        <KpiCard label="Open issues" value={formatNumber(kpis.open)} hint={`Median open age ${formatDays(kpis.medianOpenAge)}`} icon={CircleDot} tone="rose" />
        <KpiCard label="Contributors" value={formatNumber(kpis.contributors)} hint="Distinct issue authors in scope" icon={Users} tone="sky" />
        <KpiCard label="Avg complexity" value={formatNumber(kpis.avgComplexity, 1)} hint={`Median ${formatNumber(kpis.medianComplexity, 1)} · 0–64 scale`} icon={Gauge} tone="indigo" />
        <KpiCard label="Cross-domain" value={formatPct((kpis.crossDomainPct ?? 0) * 100)} hint="Issues with more than one normalized domain" icon={Globe2} tone="sky" />
        <KpiCard label="Sub-issue completion" value={formatPct((kpis.subIssueCompletion ?? 0) * 100)} hint={`${formatNumber(kpis.parents)} parents · ${formatNumber(kpis.subIssues)} child issues`} icon={GitFork} tone="teal" />
        <KpiCard label="Checklist completion" value={formatPct((kpis.checklistCompletion ?? 0) * 100)} hint={`${formatNumber(kpis.checklistIssues)} issues with checklists`} icon={ListChecks} tone="amber" />
        <KpiCard label="Comment median" value={formatNumber(kpis.medianComments, 1)} hint={`Mean ${formatNumber(kpis.avgComments, 2)} per issue`} icon={Activity} tone="slate" />
        <KpiCard label="Avg reactions" value={formatNumber(kpis.avgReactions, 2)} hint="Total reactions ÷ issues" icon={ArrowUpRight} tone="rose" />
        <KpiCard label="Data coverage" value={formatPct(100 - (kpis.untypedPct ?? 0) * 100)} hint="Share with a type label; type is 49% missing" icon={ShieldCheck} tone="teal" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Creation and closure activity"
          description="Monthly issue creation vs. observed closures in the current filtered population. Closure counts use the closure date, not the creation date."
          action={<Badge tone="slate">Last {monthly.length} months</Badge>}
          footer="Created and closed counts answer different questions. A closure in a month may belong to an issue created years earlier."
        >
          {monthly.length ? (
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthly} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="createdFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PALETTE.indigo} stopOpacity={0.26} />
                      <stop offset="100%" stopColor={PALETTE.indigo} stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="closedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PALETTE.teal} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={PALETTE.teal} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...GRID_PROPS} />
                  <XAxis dataKey="month" tick={AXIS_PROPS.tick} axisLine={AXIS_PROPS.axisLine} tickLine={false} interval={tickEvery} tickFormatter={(value: string) => value.slice(0, 4)} />
                  <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(label) => String(label)} />} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Area type="monotone" dataKey="created" name="Created" stroke={PALETTE.indigo} strokeWidth={2} fill="url(#createdFill)" />
                  <Area type="monotone" dataKey="closed" name="Closed" stroke={PALETTE.teal} strokeWidth={2} fill="url(#closedFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : null}
          <div className="mt-1 flex flex-wrap gap-4">
            <LegendDot color={PALETTE.indigo} label="Created" value={formatNumber(flow.reduce((sum, point) => sum + point.created, 0))} />
            <LegendDot color={PALETTE.teal} label="Closed" value={formatNumber(flow.reduce((sum, point) => sum + point.closed, 0))} />
          </div>
        </ChartCard>

        <ChartCard
          title="Issue type mix"
          description="Primary type token. Untyped is a missing-data bucket, not a substantive category."
          action={<Link to="/issues" className="text-[10px] font-semibold text-indigo-600 hover:underline">Explore →</Link>}
        >
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={types.slice(0, 9)} layout="vertical" margin={{ top: 2, right: 16, left: 4, bottom: 2 }}>
                <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
                <XAxis type="number" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="key" width={104} tick={{ fill: 'var(--chart-tick)', fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: string) => titleCase(value)} />
                <Tooltip content={<ChartTooltip formatter={(value) => formatNumber(Number(value))} />} />
                <Bar
                  dataKey="n"
                  name="Issues"
                  radius={[0, 4, 4, 0]}
                  onClick={(entry: { payload?: { key?: string } }) => {
                    const key = entry?.payload?.key
                    if (key) toggleFilter('types', key)
                  }}
                >
                  {types.slice(0, 9).map((entry, index) => (
                    <Cell key={entry.key} fill={typeColor(entry.key, index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="text-[10px] text-[var(--text-muted)]">Click a bar to filter the workspace by that primary type.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <ChartCard title="Resolution distribution" description="Closed issues, log-spaced bins. The heavy tail is compressed for readability.">
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resolutionBins} margin={{ top: 8, right: 8, left: -22, bottom: 28 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="label" tick={{ fill: 'var(--chart-tick)', fontSize: 8 }} interval={3} angle={-30} textAnchor="end" axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                <Bar dataKey="count" name="Issues" fill={PALETTE.indigo} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Median {formatDays(kpis.medianResolution)} · p90 {formatDays(kpis.p90Resolution)} · mean {formatDays(kpis.meanResolution)}</div>
        </ChartCard>

        <ChartCard title="Complexity tiers" description="Provided complexity score tiers: low < 25, medium 25–49.9, high ≥ 50.">
          <div className="flex h-[240px] items-center gap-2">
            <div className="h-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={tiers} dataKey="n" nameKey="key" innerRadius={54} outerRadius={82} paddingAngle={2} stroke="transparent">
                    {tiers.map((entry) => (
                      <Cell key={entry.key} fill={TIER_COLORS[entry.key] ?? PALETTE.slate} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-28 space-y-2">
              {tiers.map((tier) => (
                <div key={tier.key}>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="flex items-center gap-1.5 capitalize text-[var(--text-muted)]">
                      <span className="h-2 w-2 rounded-full" style={{ background: TIER_COLORS[tier.key] }} />
                      {tier.key}
                    </span>
                    <span className="font-semibold">{formatNumber(tier.n)}</span>
                  </div>
                  <div className="mt-1 text-[9px] text-[var(--text-muted)]">median {formatDays(tier.medianResolution)}</div>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>

        <ChartCard title="Top domains" description="Normalized domain tokens; an issue can belong to multiple domains.">
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={domains} layout="vertical" margin={{ top: 2, right: 12, left: 4, bottom: 2 }}>
                <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
                <XAxis type="number" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="key" width={92} tick={{ fill: 'var(--chart-tick)', fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: string) => titleCase(value)} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} issues`} />} />
                <Bar dataKey="n" name="Issues" fill={PALETTE.teal} radius={[0, 3, 3, 0]} onClick={(entry: { payload?: { key?: string } }) => { const key = entry?.payload?.key; if (key && key !== 'Unclassified') toggleFilter('domains', key) }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Backlog reconstruction" description="Cumulative created minus cumulative closed. This is an approximation from event dates, not a stored historical backlog.">
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthly} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="month" tick={{ fill: 'var(--chart-tick)', fontSize: 8 }} interval={Math.max(1, Math.ceil(monthly.length / 5))} tickFormatter={(value: string) => value.slice(0, 4)} axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => formatNumber(Number(value))} />} />
                <Line type="monotone" dataKey="backlog" name="Open backlog" stroke={PALETTE.amber} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Final reconstructed backlog: {formatNumber(monthly[monthly.length - 1]?.backlog ?? kpis.open)} issues.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex items-start justify-between gap-3 border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-sm font-semibold">Headline observations</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Deterministic findings from the filtered population. Full evidence is on the Insights page.</p>
            </div>
            <Link to="/insights" className="text-[10px] font-semibold text-indigo-600 hover:underline">All findings →</Link>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {findings.map((finding) => (
              <div key={finding.id} className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${finding.tone === 'warning' ? 'bg-amber-500' : finding.tone === 'critical' ? 'bg-rose-500' : finding.tone === 'positive' ? 'bg-teal-500' : 'bg-indigo-500'}`} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold">{finding.title}</span>
                      <Badge tone={finding.confidence === 'high' ? 'teal' : finding.confidence === 'medium' ? 'amber' : 'slate'}>{finding.confidence} confidence</Badge>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">{finding.finding}</p>
                    <div className="mt-1 text-[10px] text-[var(--text-muted)]">{finding.evidence.slice(0, 2).join(' · ')}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} className="text-teal-600" />
            <h3 className="text-sm font-semibold">Validation & coverage</h3>
          </div>
          <div className="mt-3 space-y-3">
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-muted)]">Summary-sheet checks</span>
                <span className="font-semibold text-teal-600">{data.validation.passedItems}/{data.validation.totalItems} passed</span>
              </div>
              <ProgressBar value={(data.validation.passedItems / data.validation.totalItems) * 100} tone="teal" className="mt-1.5" />
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-muted)]">Type coverage</span>
                <span className="font-semibold">{formatPct(100 - (kpis.untypedPct ?? 0) * 100)}</span>
              </div>
              <ProgressBar value={100 - (kpis.untypedPct ?? 0) * 100} tone="indigo" className="mt-1.5" />
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-muted)]">Priority coverage</span>
                <span className="font-semibold">{formatPct((kpis.priorityCoverage ?? 0) * 100)}</span>
              </div>
              <ProgressBar value={(kpis.priorityCoverage ?? 0) * 100} tone="amber" className="mt-1.5" />
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-muted)]">Normalized domain coverage</span>
                <span className="font-semibold">{formatPct(100 - (filtered.filter((row) => !row.keyword_domains).length / Math.max(1, filtered.length)) * 100)}</span>
              </div>
              <ProgressBar value={100 - (filtered.filter((row) => !row.keyword_domains).length / Math.max(1, filtered.length)) * 100} tone="teal" className="mt-1.5" />
            </div>
          </div>
          <div className="mt-4 rounded-xl border p-3 text-[10px] leading-relaxed text-[var(--text-muted)]" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
            <strong className="text-[var(--text)]">Read with care.</strong> The extract is a latest-state snapshot. Open issues have no resolution time; recent cohorts are right-censored. Correlation is not causation.
          </div>
          <Link to="/quality" className="mt-3 inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 hover:underline">Review methods and limitations →</Link>
        </Card>
      </div>

      {filters.types.length || filters.domains.length || filters.states.length ? (
        <div className="mt-4 text-[10px] text-[var(--text-muted)]">
          Active filters: {[
            ...filters.types.map((value) => `type=${value}`),
            ...filters.domains.map((value) => `domain=${value}`),
            ...filters.states.map((value) => `state=${value}`),
          ].join(', ')}
        </div>
      ) : null}
    </div>
  )
}
