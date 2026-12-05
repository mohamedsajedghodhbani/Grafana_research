import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownToLine,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  FileText,
  Lightbulb,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Card, KpiCard, ProgressBar, SampleWarning, StatRow } from '../components/ui'
import { computeKpis } from '../lib/analytics'
import { PALETTE } from '../lib/colors'
import { downloadText, formatDays, formatNumber, formatPct, titleCase } from '../lib/format'
import { generateInsights } from '../lib/insights'
import { useApp } from '../state/app'
import type { Insight } from '../types'

const TONE_META: Record<Insight['tone'], { color: string; label: string }> = {
  positive: { color: PALETTE.teal, label: 'Positive' },
  warning: { color: PALETTE.amber, label: 'Watch' },
  critical: { color: PALETTE.rose, label: 'Critical' },
  neutral: { color: PALETTE.indigo, label: 'Neutral' },
}

function insightIcon(tone: Insight['tone']) {
  if (tone === 'positive') return CheckCircle2
  if (tone === 'warning' || tone === 'critical') return AlertTriangle
  return Lightbulb
}

export function InsightsPage() {
  const { filtered, data, filters, activeFilterCount } = useApp()
  const allInsights = useMemo(() => generateInsights(filtered, data.snapshot, data.subissues), [filtered, data.snapshot, data.subissues])
  const [category, setCategory] = useState('All')
  const [confidence, setConfidence] = useState('All')
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<string | null>(allInsights[0]?.id ?? null)

  const categories = useMemo(() => ['All', ...new Set(allInsights.map((insight) => insight.category))], [allInsights])
  const insights = useMemo(
    () =>
      allInsights.filter((insight) => {
        if (category !== 'All' && insight.category !== category) return false
        if (confidence !== 'All' && insight.confidence !== confidence) return false
        if (query) {
          const haystack = `${insight.title} ${insight.finding} ${insight.category} ${insight.evidence.join(' ')}`.toLowerCase()
          if (!haystack.includes(query.toLowerCase())) return false
        }
        return true
      }),
    [allInsights, category, confidence, query],
  )

  const kpis = computeKpis(filtered)
  const highConfidence = allInsights.filter((insight) => insight.confidence === 'high').length
  const warnings = allInsights.filter((insight) => insight.tone === 'warning' || insight.tone === 'critical').length

  const exportCsv = () => {
    const headers = ['id', 'category', 'title', 'confidence', 'tone', 'finding', 'evidence', 'scope', 'interpretation', 'recommendation', 'limitation', 'metric', 'value']
    const escape = (value: string | undefined) => `"${(value ?? '').replace(/"/g, '""')}"`
    const lines = [headers.join(',')]
    for (const insight of allInsights) {
      lines.push(
        [
          insight.id,
          insight.category,
          insight.title,
          insight.confidence,
          insight.tone,
          insight.finding,
          insight.evidence.join(' | '),
          insight.scope,
          insight.interpretation,
          insight.recommendation,
          insight.limitation ?? '',
          insight.metric ?? '',
          insight.value ?? '',
        ]
          .map(escape)
          .join(','),
      )
    }
    downloadText(`grafana-insights-${data.snapshot}.csv`, lines.join('\n'))
  }

  const filterSummary = [
    filters.from ? `from ${filters.from}` : null,
    filters.to ? `to ${filters.to}` : null,
    filters.states.length ? `states: ${filters.states.join(', ')}` : null,
    filters.types.length ? `types: ${filters.types.join(', ')}` : null,
    filters.priorities.length ? `priorities: ${filters.priorities.join(', ')}` : null,
    filters.associations.length ? `associations: ${filters.associations.join(', ')}` : null,
    filters.domains.length ? `domains: ${filters.domains.join(', ')}` : null,
    filters.tiers.length ? `tiers: ${filters.tiers.join(', ')}` : null,
    filters.crossDomain !== 'all' ? `domain breadth: ${filters.crossDomain}` : null,
    filters.authorQuery ? `author contains "${filters.authorQuery}"` : null,
  ].filter(Boolean) as string[]

  return (
    <div>
      <div className="no-print">
        <PageHeader
          eyebrow="Insights & Findings"
          title="Evidence-backed observations, with limitations attached"
          description="Every finding below is generated deterministically from the current filtered population. Findings are suppressed when the population is too small. Each card carries its evidence, interpretation, recommendation, and limitations."
          actions={
            <>
              <button type="button" className="btn h-8" onClick={exportCsv}>
                <ArrowDownToLine size={13} /> Findings CSV
              </button>
              <button type="button" className="btn btn-primary h-8" onClick={() => window.print()}>
                <Printer size={13} /> Export PDF report
              </button>
            </>
          }
        />

        {filtered.length < 30 ? <div className="mb-4"><SampleWarning n={filtered.length}>Findings are replaced by a data-limitation notice below 30 records.</SampleWarning></div> : null}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard label="Findings" value={formatNumber(allInsights.length)} hint={`${categories.length - 1} categories`} icon={Lightbulb} tone="indigo" />
          <KpiCard label="High confidence" value={formatNumber(highConfidence)} hint="Supported by large samples and clear thresholds" icon={ShieldCheck} tone="teal" />
          <KpiCard label="Watch items" value={formatNumber(warnings)} hint="Warnings and critical observations" icon={AlertTriangle} tone="amber" />
          <KpiCard label="Issues analyzed" value={formatNumber(filtered.length)} hint={`${formatNumber(kpis.closed)} closed · ${formatNumber(kpis.open)} open`} icon={Sparkles} tone="sky" />
          <KpiCard label="Median resolution" value={formatDays(kpis.medianResolution)} hint="Closed issues in scope" icon={TrendingUp} tone="rose" />
          <KpiCard label="Snapshot" value={data.snapshot} hint="Latest-state extract; not an event stream" icon={FileText} tone="slate" />
        </div>

        <Card className="mt-4 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search findings, evidence, categories…" className="input h-9 pl-8" />
            </div>
            <select value={category} onChange={(event) => setCategory(event.target.value)} className="input h-9 w-auto min-w-[150px]">
              {categories.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
            <select value={confidence} onChange={(event) => setConfidence(event.target.value)} className="input h-9 w-auto min-w-[150px]">
              {['All', 'high', 'medium', 'low'].map((option) => (
                <option key={option} value={option}>{option === 'All' ? 'All confidence' : `${titleCase(option)} confidence`}</option>
              ))}
            </select>
            <span className="chip">{insights.length} shown</span>
          </div>
        </Card>

        <div className="mt-4 grid gap-3 xl:grid-cols-2">
          {insights.map((insight) => {
            const Icon = insightIcon(insight.tone)
            const meta = TONE_META[insight.tone]
            const isOpen = expanded === insight.id
            return (
              <Card key={insight.id} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpanded(isOpen ? null : insight.id)}
                  className="flex w-full items-start gap-3 px-5 py-4 text-left"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ background: `${meta.color}18`, color: meta.color }}>
                    <Icon size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{insight.category}</span>
                      <Badge tone={insight.confidence === 'high' ? 'teal' : insight.confidence === 'medium' ? 'amber' : 'slate'}>{insight.confidence} confidence</Badge>
                      {insight.metric && insight.value ? <span className="text-[10px] font-semibold text-[var(--text-muted)]">{insight.metric}: {insight.value}</span> : null}
                    </span>
                    <span className="mt-1.5 block text-sm font-semibold leading-snug">{insight.title}</span>
                    <span className="mt-1 block text-[11px] leading-relaxed text-[var(--text-muted)]">{insight.finding}</span>
                  </span>
                  <ChevronDown size={15} className={`mt-1 shrink-0 text-[var(--text-muted)] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen ? (
                  <div className="border-t px-5 py-4" style={{ borderColor: 'var(--border)' }}>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="label-caps mb-1">Evidence</div>
                        <ul className="space-y-1">
                          {insight.evidence.map((item) => (
                            <li key={item} className="flex items-start gap-1.5 text-[11px] leading-relaxed">
                              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ background: meta.color }} />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="label-caps mb-1">Scope</div>
                        <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">{insight.scope}</p>
                        <div className="mt-2 label-caps mb-1">Interpretation</div>
                        <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">{insight.interpretation}</p>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
                        <div className="label-caps mb-1">Recommendation</div>
                        <p className="text-[11px] leading-relaxed">{insight.recommendation}</p>
                      </div>
                      <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
                        <div className="label-caps mb-1">Limitation</div>
                        <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">{insight.limitation ?? 'No additional limitation recorded.'}</p>
                      </div>
                    </div>
                  </div>
                ) : null}
              </Card>
            )
          })}
        </div>

        {!insights.length ? (
          <Card className="mt-4 p-8 text-center">
            <CircleHelp size={22} className="mx-auto text-[var(--text-muted)]" />
            <div className="mt-2 text-sm font-semibold">No findings match these filters</div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Try clearing the search or selecting a different category.</p>
          </Card>
        ) : null}

        <Card className="mt-4 p-5">
          <div className="flex items-center gap-2">
            <BookOpen size={15} className="text-indigo-600" />
            <h3 className="text-sm font-semibold">How to read these findings</h3>
          </div>
          <div className="mt-2 grid gap-3 text-[11px] leading-relaxed text-[var(--text-muted)] sm:grid-cols-3">
            <p><strong className="text-[var(--text)]">Deterministic.</strong> Findings are produced by explicit rules and thresholds in the app. They are not generated by a language model and do not invent context.</p>
            <p><strong className="text-[var(--text)]">Evidence first.</strong> Each finding lists the counts and statistics behind it. Open the related page to inspect the underlying distributions and filters.</p>
            <p><strong className="text-[var(--text)]">Limitations apply.</strong> Latest-state snapshot, missing classifications, right-censoring, and observational data all constrain what can be concluded.</p>
          </div>
        </Card>
      </div>

      <div className="print-only print-report">
        <div className="mb-5 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-600">Grafana Issue Intelligence</div>
          <h1 className="mt-1 text-2xl font-bold">Analytical Report</h1>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            Snapshot {data.snapshot} · generated {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} · {formatNumber(filtered.length)} issues in scope
          </div>
          <div className="mt-2 text-[10px] text-[var(--text-muted)]">
            Filters: {filterSummary.length ? filterSummary.join(' · ') : 'none (full dataset)'}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-3">
          {[
            ['Total issues', formatNumber(kpis.total)],
            ['Closure rate', formatPct((kpis.closureRate ?? 0) * 100)],
            ['Median resolution', formatDays(kpis.medianResolution)],
            ['Open issues', formatNumber(kpis.open)],
            ['Contributors', formatNumber(kpis.contributors)],
            ['Cross-domain', formatPct((kpis.crossDomainPct ?? 0) * 100)],
            ['Sub-issue completion', formatPct((kpis.subIssueCompletion ?? 0) * 100)],
            ['Type coverage', formatPct(100 - (kpis.untypedPct ?? 0) * 100)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
              <div className="text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</div>
              <div className="mt-1 text-base font-semibold">{value}</div>
            </div>
          ))}
        </div>

        <h2 className="mt-6 border-b pb-1 text-sm font-bold" style={{ borderColor: 'var(--border)' }}>Findings</h2>
        <div className="mt-3 space-y-3">
          {allInsights.map((insight, index) => (
            <div key={insight.id} className="rounded-xl border p-3" style={{ borderColor: 'var(--border)', breakInside: 'avoid' }}>
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-semibold">{index + 1}. {insight.title}</div>
                <div className="shrink-0 text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{insight.confidence} confidence</div>
              </div>
              <div className="mt-1 text-[10px] leading-relaxed">{insight.finding}</div>
              <div className="mt-1.5 text-[9px] leading-relaxed text-[var(--text-muted)]">
                <strong>Evidence:</strong> {insight.evidence.join(' · ')}
              </div>
              <div className="mt-1 text-[9px] leading-relaxed text-[var(--text-muted)]">
                <strong>Interpretation:</strong> {insight.interpretation}
              </div>
              <div className="mt-1 text-[9px] leading-relaxed text-[var(--text-muted)]">
                <strong>Recommendation:</strong> {insight.recommendation}
              </div>
              {insight.limitation ? <div className="mt-1 text-[9px] leading-relaxed text-[var(--text-muted)]"><strong>Limitation:</strong> {insight.limitation}</div> : null}
            </div>
          ))}
        </div>

        <h2 className="mt-6 border-b pb-1 text-sm font-bold" style={{ borderColor: 'var(--border)' }}>Methods and limitations</h2>
        <div className="mt-2 space-y-1.5 text-[9px] leading-relaxed text-[var(--text-muted)]">
          {Object.entries(data.meta.methods).map(([key, value]) => (
            <div key={key}><strong className="text-[var(--text)]">{titleCase(key)}:</strong> {value}</div>
          ))}
          <div className="pt-1">
            <strong className="text-[var(--text)]">Source:</strong> {data.meta.sources.map((source) => source.file).join('; ')}. Summary-sheet validation: {data.validation.passedItems}/{data.validation.totalItems} checks passed.
          </div>
          {data.meta.limitations.map((limitation) => (
            <div key={limitation}>• {limitation}</div>
          ))}
        </div>
      </div>
    </div>
  )
}
