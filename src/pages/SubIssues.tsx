import { useMemo, useState } from 'react'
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
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  GitFork,
  ListChecks,
  Search,
  SplitSquareVertical,
  Timer,
} from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Card, ChartCard, KpiCard, ProgressBar, SampleWarning, StatRow } from '../components/ui'
import { AXIS_PROPS, ChartTooltip, GRID_PROPS } from '../components/charts/ChartKit'
import { checklistStats, computeKpis } from '../lib/analytics'
import { PALETTE, colorFor, tierColor } from '../lib/colors'
import { formatDate, formatDays, formatNumber, formatPct, titleCase } from '../lib/format'
import { useApp } from '../state/app'
import type { ParentIssue } from '../types'

const COMPLETION_BUCKETS = [
  { key: '0%', min: 0, max: 0 },
  { key: '1–25%', min: 0.0001, max: 0.25 },
  { key: '26–50%', min: 0.25, max: 0.5 },
  { key: '51–75%', min: 0.5, max: 0.75 },
  { key: '76–99%', min: 0.75, max: 0.9999 },
  { key: '100%', min: 1, max: 1 },
]

export function SubIssues() {
  const { filtered, data, activeFilterCount } = useApp()
  const kpis = computeKpis(filtered)
  const [selected, setSelected] = useState<number | null>(312)
  const [search, setSearch] = useState('')
  const [onlyIncomplete, setOnlyIncomplete] = useState(false)

  const filteredNumbers = useMemo(() => {
    const set = new Set<number>()
    for (const row of filtered) if (row.has_sub_issues) set.add(row.number)
    return set
  }, [filtered])

  const parents = useMemo(
    () => data.subissues.parents.filter((parent) => filteredNumbers.has(parent.number)),
    [data.subissues.parents, filteredNumbers],
  )

  const visibleParents = useMemo(() => {
    let list = parents
    if (search) list = list.filter((parent) => String(parent.number).includes(search) || parent.title.toLowerCase().includes(search.toLowerCase()))
    if (onlyIncomplete) list = list.filter((parent) => parent.completionPct < 100)
    return [...list].sort((a, b) => b.subIssuesTotal - a.subIssuesTotal)
  }, [parents, search, onlyIncomplete])

  const activeParent: ParentIssue | undefined = useMemo(
    () => parents.find((parent) => parent.number === selected) ?? parents[0],
    [parents, selected],
  )

  const checklist = useMemo(() => checklistStats(filtered), [filtered])
  const completion = useMemo(() => {
    const total = parents.reduce((sum, parent) => sum + parent.subIssuesTotal, 0)
    const done = parents.reduce((sum, parent) => sum + parent.subIssuesCompleted, 0)
    return { total, done, rate: total ? done / total : null }
  }, [parents])

  const buckets = useMemo(
    () =>
      COMPLETION_BUCKETS.map((bucket) => ({
        key: bucket.key,
        parents: parents.filter((parent) => {
          const ratio = parent.subIssuesTotal > 0 ? parent.subIssuesCompleted / parent.subIssuesTotal : 0
          return ratio >= bucket.min && ratio <= bucket.max
        }).length,
      })),
    [parents],
  )

  const scatter = useMemo(
    () =>
      parents
        .filter((parent) => parent.subIssuesTotal > 0)
        .map((parent) => ({
          x: parent.subIssuesTotal,
          y: parent.completionPct,
          z: parent.complexity ?? 1,
          number: parent.number,
          title: parent.title,
        })),
    [parents],
  )

  const mismatchCount = data.subissues.summary.stateMismatches
  const missingLinks = data.subissues.summary.linksMissingFromData

  return (
    <div>
      <PageHeader
        eyebrow="Sub-Issues & Relationships"
        title="Parent-child structure, completion, and checklist progress"
        description="The Data sheet is treated as authoritative for sub-issue counts and completion. The separate links workbook supplies child-level detail, but is partial and contains state inconsistencies that are flagged below."
        actions={
          <>
            <Badge tone="slate">{formatNumber(parents.length)} parents in scope</Badge>
            {activeFilterCount ? <Badge tone="indigo">{activeFilterCount} filters</Badge> : null}
            <Badge tone={mismatchCount ? 'amber' : 'teal'}>
              <AlertTriangle size={11} className="mr-1" /> {formatNumber(mismatchCount)} link mismatches
            </Badge>
          </>
        }
      />

      {filtered.length < 30 ? <div className="mb-4"><SampleWarning n={filtered.length} /></div> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Parent issues" value={formatNumber(parents.length)} hint={`${formatPct((kpis.subIssueParentsPct ?? 0) * 100)} of issues in scope have children`} icon={GitFork} tone="indigo" />
        <KpiCard label="Aggregate children" value={formatNumber(completion.total)} hint="Sum of sub_issues_total on parent rows" icon={SplitSquareVertical} tone="sky" />
        <KpiCard label="Completed children" value={formatNumber(completion.done)} hint={`${formatPct((completion.rate ?? 0) * 100)} completion`} icon={CheckCircle2} tone="teal" />
        <KpiCard label="Checklist issues" value={formatNumber(checklist.issues)} hint={`${formatNumber(checklist.totalItems)} total items`} icon={ListChecks} tone="amber" />
        <KpiCard label="Checklist completion" value={formatPct((checklist.completionRate ?? 0) * 100)} hint={`${formatNumber(checklist.doneItems)} of ${formatNumber(checklist.totalItems)} items checked`} icon={ListChecks} tone="rose" />
        <KpiCard label="Median child count" value={formatNumber(parents.length ? median(parents.map((parent) => parent.subIssuesTotal)) : null, 0)} hint={`Max ${formatNumber(Math.max(...parents.map((parent) => parent.subIssuesTotal), 0))} children on a single parent`} icon={GitFork} tone="slate" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Parent completion distribution" description="Parents grouped by the share of their aggregate sub-issues that are completed. This uses Data aggregates, not link-level states.">
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buckets} margin={{ top: 8, right: 10, left: -22, bottom: 22 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="key" tick={{ fill: 'var(--chart-tick)', fontSize: 10 }} axisLine={false} tickLine={false} label={{ value: 'Share of children completed', position: 'insideBottom', offset: -12, fontSize: 9, fill: 'var(--chart-tick)' }} />
                <YAxis tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(Number(value))} parents`} />} />
                <Bar dataKey="parents" name="Parents" radius={[3, 3, 0, 0]}>
                  {buckets.map((bucket, index) => (
                    <Cell key={bucket.key} fill={index === buckets.length - 1 ? PALETTE.teal : index === 0 ? PALETTE.rose : colorFor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Fully complete parents are common because parent closure often happens after children are done. However, a meaningful tail remains incomplete.</div>
        </ChartCard>

        <ChartCard title="Parent volume vs. completion" description="Each point is a parent issue. Bubble size is complexity. High-volume parents in the lower region are the most likely candidates for coordination review.">
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 14, left: -20, bottom: 12 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis type="number" dataKey="x" name="Children" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} scale="log" domain={['auto', 'auto']} />
                <YAxis type="number" dataKey="y" name="Completion" tick={AXIS_PROPS.tick} axisLine={false} tickLine={false} domain={[0, 100]} tickFormatter={(value: number) => `${value}%`} />
                <ZAxis type="number" dataKey="z" range={[24, 260]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={
                    <ChartTooltip
                      formatter={(value, name) => (name === 'Completion' ? formatPct(Number(value)) : formatNumber(Number(value), 1))}
                    />
                  }
                />
                <Scatter data={scatter} name="Parents" fill={PALETTE.indigo} fillOpacity={0.45} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">Completion is completed children ÷ aggregate children. A parent can be closed while some children remain open.</div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-col gap-2 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-sm font-semibold">Parent issues</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Select a row to inspect its child links. The list is limited to parents present in the filtered population.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Parent # or title…" className="input h-8 w-44 pl-8" />
              </div>
              <button type="button" className={`btn h-8 ${onlyIncomplete ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200' : ''}`} onClick={() => setOnlyIncomplete((value) => !value)}>
                Incomplete only
              </button>
            </div>
          </div>
          <div className="max-h-[430px] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0" style={{ background: 'var(--surface)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <th className="table-head">Parent</th>
                  <th className="table-head">State</th>
                  <th className="table-head text-right">Children</th>
                  <th className="table-head text-right">Done</th>
                  <th className="table-head text-right">Completion</th>
                  <th className="table-head text-right">Complexity</th>
                  <th className="table-head" />
                </tr>
              </thead>
              <tbody>
                {visibleParents.map((parent) => {
                  const isActive = activeParent?.number === parent.number
                  return (
                    <tr
                      key={parent.number}
                      className={`cursor-pointer border-b transition-colors last:border-0 ${isActive ? 'bg-indigo-50/60 dark:bg-indigo-500/5' : 'hover:bg-[var(--surface-muted)]'}`}
                      style={{ borderColor: 'var(--border)' }}
                      onClick={() => setSelected(parent.number)}
                    >
                      <td className="table-cell max-w-[320px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">#{parent.number}</span>
                          <span className="truncate font-medium" title={parent.title}>{parent.title}</span>
                        </div>
                      </td>
                      <td className="table-cell">
                        <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${parent.state === 'closed' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'}`}>
                          {parent.state}
                        </span>
                      </td>
                      <td className="table-cell text-right tabular-nums">{formatNumber(parent.subIssuesTotal)}</td>
                      <td className="table-cell text-right tabular-nums">{formatNumber(parent.subIssuesCompleted)}</td>
                      <td className="table-cell text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, parent.completionPct)}%`, background: parent.completionPct === 100 ? PALETTE.teal : parent.completionPct >= 50 ? PALETTE.amber : PALETTE.rose }} />
                          </div>
                          <span className="w-10 text-right tabular-nums">{formatPct(parent.completionPct)}</span>
                        </div>
                      </td>
                      <td className="table-cell text-right tabular-nums">{formatNumber(parent.complexity, 1)}</td>
                      <td className="table-cell text-right"><ChevronRight size={13} className={isActive ? 'text-indigo-600' : 'text-[var(--text-muted)]'} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!visibleParents.length ? <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">No parents match the current search or filters.</div> : null}
          </div>
        </Card>

        <Card className="flex flex-col">
          {activeParent ? (
            <>
              <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="label-caps">Parent detail</span>
                  <a href={activeParent.url} target="_blank" rel="noreferrer" className="text-[10px] font-semibold text-indigo-600 hover:underline">Open on GitHub ↗</a>
                </div>
                <div className="mt-1 text-xs font-semibold leading-snug">{activeParent.title}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                  <span className="font-mono">#{activeParent.number}</span>
                  <span>·</span>
                  <span>{activeParent.state}</span>
                  <span>·</span>
                  <span>{titleCase(activeParent.type)}</span>
                  {activeParent.tier ? (
                    <>
                      <span>·</span>
                      <span className="capitalize" style={{ color: tierColor(activeParent.tier) }}>{activeParent.tier} complexity</span>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="flex-1 overflow-auto px-5 py-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="label-caps">Child links</span>
                  <span className="text-[10px] text-[var(--text-muted)]">{activeParent.children.length} rows · {activeParent.childRows} link rows</span>
                </div>
                <div className="space-y-1.5">
                  {activeParent.children.slice(0, 80).map((child) => (
                    <div key={`${child.number}-${child.url}`} className="rounded-lg border px-2.5 py-1.5" style={{ borderColor: 'var(--border)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <a href={child.url} target="_blank" rel="noreferrer" className="min-w-0 truncate text-[11px] font-medium hover:underline">{child.title}</a>
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${child.state === 'closed' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'}`}>{child.state}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[9px] text-[var(--text-muted)]">
                        <span className="font-mono">#{child.number}</span>
                        {!child.existsInData ? <span className="rounded bg-amber-100 px-1 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">not in main data</span> : null}
                        {child.stateMismatch ? <span className="rounded bg-rose-100 px-1 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200">state mismatch</span> : null}
                        {child.stateSource === 'data' ? <span className="text-teal-600 dark:text-teal-400">state from Data</span> : null}
                      </div>
                    </div>
                  ))}
                  {!activeParent.children.length ? <div className="rounded-lg border border-dashed p-4 text-center text-[11px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border)' }}>No child-level link rows for this parent. Data aggregates are still authoritative.</div> : null}
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-[var(--text-muted)]">Select a parent to inspect child links.</div>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard title="Checklist item distribution" description="Issues with Markdown task lists, by number of checklist items. Checklists are often used for migrations and multi-step plans.">
          <div className="space-y-2">
            {[
              { label: 'Fully complete', value: checklist.fullyComplete, total: checklist.issues, color: PALETTE.teal },
              { label: 'Partially complete', value: checklist.issues - checklist.fullyComplete - checklist.zeroComplete, total: checklist.issues, color: PALETTE.amber },
              { label: 'Zero complete', value: checklist.zeroComplete, total: checklist.issues, color: PALETTE.rose },
            ].map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--text-muted)]">{item.label}</span>
                  <span className="font-semibold">{formatNumber(item.value)}</span>
                </div>
                <ProgressBar value={(item.value / Math.max(1, item.total)) * 100} tone={item.label === 'Fully complete' ? 'teal' : item.label === 'Zero complete' ? 'rose' : 'amber'} className="mt-1" />
              </div>
            ))}
          </div>
          <div className="mt-3">
            <StatRow label="Issues with checklists" value={formatNumber(checklist.issues)} />
            <StatRow label="Total checklist items" value={formatNumber(checklist.totalItems)} />
            <StatRow label="Items checked" value={`${formatNumber(checklist.doneItems)} (${formatPct((checklist.completionRate ?? 0) * 100)})`} />
            <StatRow label="Median items per issue" value={formatNumber(checklist.medianItems, 0)} />
          </div>
        </ChartCard>

        <ChartCard title="Link workbook quality" description="Comparison of the separate sub-issue links workbook against the main Data aggregates. Data is authoritative where they disagree.">
          <div className="space-y-1">
            <StatRow label="Parents in links workbook" value={formatNumber(data.subissues.summary.parents)} />
            <StatRow label="Children in main data" value={formatNumber(data.subissues.summary.childrenInData)} />
            <StatRow label="Aggregate children (Data)" value={formatNumber(data.subissues.summary.aggregateChildren)} />
            <StatRow label="Unique link rows" value={formatNumber(data.subissues.summary.uniqueLinks)} />
            <StatRow label="Duplicate link rows" value={formatNumber(data.subissues.summary.duplicateLinkRows)} tone="amber" />
            <StatRow label="Children missing from Data" value={formatNumber(missingLinks)} tone="rose" />
            <StatRow label="State mismatches" value={formatNumber(mismatchCount)} tone="amber" />
            <StatRow label="Parents missing from links" value={formatNumber(data.subissues.summary.parentsMissingFromLinks)} tone="amber" />
          </div>
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[10px] leading-relaxed text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
            The links workbook appears to be a partial extraction that includes pull requests and may reflect a different snapshot. Do not use child-level state to override parent aggregates.
          </div>
        </ChartCard>

        <ChartCard title="Structure summary" description="High-level measures of how much of the issue population is organized into parent-child work.">
          <div className="space-y-1">
            <StatRow label="Parents in scope" value={formatNumber(parents.length)} />
            <StatRow label="Parents fully complete" value={formatNumber(parents.filter((parent) => parent.completionPct === 100).length)} tone="teal" />
            <StatRow label="Parents with zero progress" value={formatNumber(parents.filter((parent) => parent.completionPct === 0).length)} tone="rose" />
            <StatRow label="Aggregate children" value={formatNumber(completion.total)} />
            <StatRow label="Completed children" value={formatNumber(completion.done)} />
            <StatRow label="Completion rate" value={formatPct((completion.rate ?? 0) * 100)} />
            <StatRow label="Sub-issues that are themselves parents" value={formatNumber(filtered.filter((row) => row.is_sub_issue && row.has_sub_issues).length)} />
          </div>
          <div className="mt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">
            Parent closure and child completion are different measures. A parent may be closed with descoped children, or remain open after all children are done.
          </div>
        </ChartCard>
      </div>
    </div>
  )
}

function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}
