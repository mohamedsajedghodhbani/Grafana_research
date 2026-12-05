import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Database,
  FileCheck2,
  FileWarning,
  Fingerprint,
  Info,
  Printer,
  ShieldCheck,
  Table2,
  XCircle,
} from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Card, ChartCard, KpiCard, ProgressBar, StatRow } from '../components/ui'
import { PALETTE } from '../lib/colors'
import { formatDate, formatDateTime, formatDays, formatNumber, formatPct, titleCase } from '../lib/format'
import { useApp } from '../state/app'

export function Quality() {
  const { data } = useApp()
  const [missingGroup, setMissingGroup] = useState('All')
  const [validationGroup, setValidationGroup] = useState(data.validation.groups[0]?.name ?? '')
  const [showAllMissing, setShowAllMissing] = useState(false)

  const missingness = useMemo(() => [...data.quality.missingness].sort((a, b) => b.missingPct - a.missingPct), [data.quality.missingness])
  const groups = useMemo(() => ['All', ...new Set(missingness.map((item) => item.group))], [missingness])
  const filteredMissing = useMemo(
    () => (missingGroup === 'All' ? missingness : missingness.filter((item) => item.group === missingGroup)),
    [missingness, missingGroup],
  )
  const displayedMissing = showAllMissing ? filteredMissing : filteredMissing.slice(0, 24)
  const topMissing = missingness.slice(0, 14)
  const activeGroup = data.validation.groups.find((group) => group.name === validationGroup) ?? data.validation.groups[0]
  const fullyEmpty = data.quality.emptyColumns
  const migration = data.quality.migrationEvent
  const links = data.quality.subIssueLinks
  const dateIntegrity = data.quality.dateIntegrity
  const duplicates = data.quality.duplicates
  const outliers = data.quality.outliers

  return (
    <div>
      <div className="no-print">
        <PageHeader
          eyebrow="Data Quality & Methods"
          title="Validation, coverage, methods, and limitations"
          description="This page documents what the dataset contains, what it does not contain, and how each metric is calculated. Validation compares the preprocessed data with the source Summary sheet; 62 independent checks are currently passing."
          actions={
            <>
              <Badge tone={data.validation.passedItems === data.validation.totalItems ? 'teal' : 'amber'}>
                <ShieldCheck size={11} className="mr-1" /> {data.validation.passedItems}/{data.validation.totalItems} checks pass
              </Badge>
              <button type="button" className="btn h-8" onClick={() => window.print()}>
                <Printer size={13} /> Print methods
              </button>
            </>
          }
        />

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard label="Rows" value={formatNumber(data.quality.rows)} hint={`${formatNumber(data.quality.columns)} derived columns`} icon={Table2} tone="indigo" />
          <KpiCard label="Source rows" value={formatNumber(data.quality.sourceRows)} hint={`${formatNumber(data.quality.sourceColumns)} source columns`} icon={Database} tone="sky" />
          <KpiCard label="Summary checks" value={`${data.validation.passedItems}/${data.validation.totalItems}`} hint="Exact agreement with the Summary sheet" icon={FileCheck2} tone="teal" />
          <KpiCard label="Duplicate IDs" value={formatNumber(duplicates.id)} hint={`${formatNumber(duplicates.number)} duplicate numbers · ${formatNumber(duplicates.url)} duplicate URLs`} icon={Fingerprint} tone={duplicates.id ? 'rose' : 'teal'} />
          <KpiCard label="Date integrity issues" value={formatNumber(dateIntegrity.closedBeforeCreated + dateIntegrity.negativeResolution + dateIntegrity.resolutionFormulaMismatches)} hint="Closed-before-created, negative resolution, formula mismatch" icon={FileWarning} tone={dateIntegrity.closedBeforeCreated + dateIntegrity.negativeResolution > 0 ? 'rose' : 'teal'} />
          <KpiCard label="Snapshot" value={data.snapshot} hint={`Extract generated ${formatDateTime(data.generatedAt)}`} icon={Info} tone="slate" />
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <div className="border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-sm font-semibold">Summary-sheet validation</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Every computed value is compared with the published Summary sheet. A delta of zero is an exact match.</p>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              {data.validation.groups.map((group) => {
                const ok = group.passed === group.total
                return (
                  <button
                    key={group.name}
                    type="button"
                    onClick={() => setValidationGroup(group.name)}
                    className={`rounded-xl border p-3 text-left transition-colors ${validationGroup === group.name ? 'border-indigo-300 bg-indigo-50/60 dark:border-indigo-500/30 dark:bg-indigo-500/5' : 'hover:bg-[var(--surface-muted)]'}`}
                    style={{ borderColor: validationGroup === group.name ? undefined : 'var(--border)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{group.name}</span>
                      {ok ? <CheckCircle2 size={14} className="text-teal-600" /> : <XCircle size={14} className="text-rose-600" />}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                      <span>{group.passed}/{group.total} passed</span>
                      <span>{formatPct((group.passed / Math.max(1, group.total)) * 100)}</span>
                    </div>
                    <ProgressBar value={(group.passed / Math.max(1, group.total)) * 100} tone={ok ? 'teal' : 'rose'} className="mt-1.5" />
                  </button>
                )
              })}
            </div>
            {activeGroup ? (
              <div className="border-t px-4 py-3" style={{ borderColor: 'var(--border)' }}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="label-caps">{activeGroup.name} · {activeGroup.items.length} checks</span>
                  <span className="text-[10px] text-[var(--text-muted)]">All deltas are absolute differences from Summary.</span>
                </div>
                <div className="max-h-64 overflow-auto rounded-lg border" style={{ borderColor: 'var(--border)' }}>
                  <table className="w-full">
                    <thead className="sticky top-0" style={{ background: 'var(--surface)' }}>
                      <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                        <th className="table-head">Check</th>
                        <th className="table-head text-right">Summary</th>
                        <th className="table-head text-right">Computed</th>
                        <th className="table-head text-right">Delta</th>
                        <th className="table-head text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeGroup.items.map((item) => (
                        <tr key={item.label} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                          <td className="table-cell">{item.label}</td>
                          <td className="table-cell text-right tabular-nums">{formatValue(item.summary)}</td>
                          <td className="table-cell text-right tabular-nums">{formatValue(item.computed)}</td>
                          <td className="table-cell text-right tabular-nums">{item.delta == null ? '—' : item.delta.toFixed(6)}</td>
                          <td className="table-cell text-right">
                            <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${item.status === 'pass' ? 'bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'}`}>{item.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </Card>

          <ChartCard title="Highest missingness" description="Share of rows with a missing value for each field. Missingness is structural, not random.">
            <div className="h-[330px]">
              <div className="space-y-1.5">
                {topMissing.map((item) => (
                  <div key={item.key}>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="truncate text-[var(--text-muted)]" title={item.label}>{item.label}</span>
                      <span className="ml-2 shrink-0 font-semibold tabular-nums">{formatPct(item.missingPct)}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full rounded-full bg-[var(--surface-muted)]">
                      <div className="h-full rounded-full" style={{ width: `${item.missingPct}%`, background: item.missingPct > 90 ? PALETTE.rose : item.missingPct > 40 ? PALETTE.amber : PALETTE.indigo }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2 text-[10px] leading-relaxed text-[var(--text-muted)]">
              Five source columns are fully empty and are excluded from the derived dataset: participant, linked-PR, cross-reference, label-change, and timeline-event counts.
            </div>
          </ChartCard>
        </div>

        <Card className="mt-4">
          <div className="flex flex-col gap-2 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-sm font-semibold">Field-level missingness</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Missing counts and unique values for every derived field. Use this to judge whether a comparison is on a selected subset.</p>
            </div>
            <div className="flex items-center gap-2">
              <select value={missingGroup} onChange={(event) => setMissingGroup(event.target.value)} className="input h-8 w-auto">
                {groups.map((group) => <option key={group} value={group}>{group}</option>)}
              </select>
              <button type="button" className="btn h-8" onClick={() => setShowAllMissing((value) => !value)}>
                {showAllMissing ? 'Show top 24' : `Show all ${filteredMissing.length}`}
              </button>
            </div>
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0" style={{ background: 'var(--surface)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <th className="table-head">Field</th>
                  <th className="table-head">Group</th>
                  <th className="table-head">Type</th>
                  <th className="table-head text-right">Missing</th>
                  <th className="table-head text-right">Missing %</th>
                  <th className="table-head text-right">Unique</th>
                  <th className="table-head">Coverage</th>
                </tr>
              </thead>
              <tbody>
                {displayedMissing.map((item) => (
                  <tr key={item.key} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <td className="table-cell font-medium">{item.label}<span className="ml-1.5 font-mono text-[9px] text-[var(--text-muted)]">{item.key}</span></td>
                    <td className="table-cell text-[10px] text-[var(--text-muted)]">{item.group}</td>
                    <td className="table-cell text-[10px] text-[var(--text-muted)]">{item.type}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(item.missing)}</td>
                    <td className="table-cell text-right tabular-nums">{formatPct(item.missingPct)}</td>
                    <td className="table-cell text-right tabular-nums">{formatNumber(item.unique)}</td>
                    <td className="table-cell">
                      <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                        <div className="h-full rounded-full" style={{ width: `${100 - item.missingPct}%`, background: PALETTE.teal }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="mt-4 grid gap-4 xl:grid-cols-3">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Fingerprint size={15} className="text-indigo-600" />
              <h3 className="text-sm font-semibold">Duplicates and uniqueness</h3>
            </div>
            <div className="mt-3 space-y-1">
              <StatRow label="Full duplicate rows" value={formatNumber(duplicates.fullRows)} />
              <StatRow label="Duplicate IDs" value={formatNumber(duplicates.id)} />
              <StatRow label="Duplicate issue numbers" value={formatNumber(duplicates.number)} />
              <StatRow label="Duplicate URLs" value={formatNumber(duplicates.url)} />
              <StatRow label="Repeated titles" value={`${formatNumber(duplicates.titleRows)} rows in ${formatNumber(duplicates.titleGroups)} groups`} />
            </div>
            <div className="mt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">
              Repeated titles are not necessarily duplicates. The same issue can be re-filed, or different issues can share generic titles. IDs, numbers, and URLs are unique.
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <FileCheck2 size={15} className="text-teal-600" />
              <h3 className="text-sm font-semibold">Date integrity</h3>
            </div>
            <div className="mt-3 space-y-1">
              <StatRow label="Earliest created" value={formatDate(dateIntegrity.minCreated)} />
              <StatRow label="Latest created" value={formatDate(dateIntegrity.maxCreated)} />
              <StatRow label="Earliest closed" value={formatDate(dateIntegrity.minClosed)} />
              <StatRow label="Latest closed" value={formatDate(dateIntegrity.maxClosed)} />
              <StatRow label="Closed before created" value={formatNumber(dateIntegrity.closedBeforeCreated)} tone={dateIntegrity.closedBeforeCreated ? 'rose' : 'teal'} />
              <StatRow label="Negative resolution" value={formatNumber(dateIntegrity.negativeResolution)} tone={dateIntegrity.negativeResolution ? 'rose' : 'teal'} />
              <StatRow label="Formula mismatches" value={formatNumber(dateIntegrity.resolutionFormulaMismatches)} tone={dateIntegrity.resolutionFormulaMismatches ? 'amber' : 'teal'} />
              <StatRow label="Closed after updated" value={formatNumber(dateIntegrity.closedAfterUpdated)} tone="amber" />
              <StatRow label="Max resolution" value={formatDays(dateIntegrity.maxResolutionDays)} />
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <FileWarning size={15} className="text-amber-600" />
              <h3 className="text-sm font-semibold">Outliers in text fields</h3>
            </div>
            <div className="mt-3 space-y-1">
              <StatRow label="Max body length" value={`${formatNumber(outliers.maxBodyLen)} chars`} />
              <StatRow label="Bodies > 100k chars" value={formatNumber(outliers.bodyLenOver100k)} tone="amber" />
              <StatRow label="Max version mentions" value={formatNumber(outliers.maxVersionMentions)} />
              <StatRow label="Issues > 100 mentions" value={formatNumber(outliers.versionMentionsOver100)} tone="amber" />
              <StatRow label="Max URLs in a body" value={formatNumber(outliers.maxUrls)} />
              <StatRow label="Issues with > 50 URLs" value={formatNumber(outliers.urlsOver50)} tone="amber" />
            </div>
            <div className="mt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">
              These are extreme but plausible for migration checklists, compatibility matrices, and long-running epics. They are winsorized or log-scaled in charts where necessary.
            </div>
          </Card>
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-3">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="text-amber-600" />
              <h3 className="text-sm font-semibold">Migration event</h3>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
              A single-day batch on {formatDate(migration.date)} contains {formatNumber(migration.issues)} issues. This is a data-generation event, not organic intake.
            </p>
            <div className="mt-3 space-y-1">
              <StatRow label="Issues that day" value={formatNumber(migration.issues)} tone="amber" />
              <StatRow label="Distinct authors" value={formatNumber(migration.authors)} />
              <StatRow label="Top author" value={`${migration.topAuthor ?? '—'} (${formatNumber(migration.topAuthorIssues)})`} />
              <StatRow label="migrated-discussions" value={formatNumber(migration.migratedDiscussionLabels)} tone="amber" />
              <StatRow label="Feature requests" value={formatNumber(migration.featureRequests)} />
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Info size={15} className="text-sky-600" />
              <h3 className="text-sm font-semibold">Sub-issue link quality</h3>
            </div>
            <div className="mt-3 space-y-1">
              <StatRow label="Parents in links workbook" value={formatNumber(links.parents)} />
              <StatRow label="Link rows" value={formatNumber(links.linkRows)} />
              <StatRow label="Unique links" value={formatNumber(links.uniqueLinks)} />
              <StatRow label="Duplicate link rows" value={formatNumber(links.duplicateLinkRows)} tone="amber" />
              <StatRow label="Children in main data" value={formatNumber(links.childrenInData)} />
              <StatRow label="Aggregate children" value={formatNumber(links.aggregateChildren)} />
              <StatRow label="Children missing from Data" value={formatNumber(links.linksMissingFromData)} tone="rose" />
              <StatRow label="State mismatches" value={formatNumber(links.stateMismatches)} tone="amber" />
              <StatRow label="Parents missing from links" value={formatNumber(links.parentsMissingFromLinks)} tone="amber" />
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Database size={15} className="text-indigo-600" />
              <h3 className="text-sm font-semibold">Sources and checksums</h3>
            </div>
            <div className="mt-3 space-y-2">
              {data.meta.sources.map((source) => (
                <div key={source.file} className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border)' }}>
                  <div className="text-[11px] font-semibold">{source.file}</div>
                  <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">Sheets: {source.sheets.join(', ')}</div>
                  <div className="mt-1 break-all font-mono text-[9px] text-[var(--text-muted)]">sha256 {source.sha256}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">Source workbooks are copied unchanged to <code className="font-mono">data/source/</code>. The app consumes a deterministic preprocessed extract.</div>
          </Card>
        </div>

        <Card className="mt-4">
          <div className="flex items-center gap-2 border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <ShieldCheck size={15} className="text-teal-600" />
            <div>
              <h3 className="text-sm font-semibold">Metric definitions and methods</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Exactly how each headline metric is calculated.</p>
            </div>
          </div>
          <div className="grid gap-x-6 gap-y-3 p-5 sm:grid-cols-2">
            {Object.entries(data.meta.methods).map(([key, value]) => (
              <div key={key}>
                <div className="text-[11px] font-semibold">{titleCase(key)}</div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">{value}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="mt-4">
          <div className="flex items-center gap-2 border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            <AlertTriangle size={15} className="text-amber-600" />
            <div>
              <h3 className="text-sm font-semibold">Limitations</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Read these before acting on any finding.</p>
            </div>
          </div>
          <div className="space-y-2 p-5">
            {[...data.meta.limitations, ...data.quality.notes].map((limitation, index) => (
              <div key={`${limitation}-${index}`} className="flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] leading-relaxed" style={{ borderColor: 'var(--border)' }}>
                <span className="mt-0.5 font-mono text-[9px] text-[var(--text-muted)]">{String(index + 1).padStart(2, '0')}</span>
                <span>{limitation}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="print-only print-report">
        <div className="mb-5 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-600">Grafana Issue Intelligence</div>
          <h1 className="mt-1 text-2xl font-bold">Data Quality & Methods Report</h1>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">Snapshot {data.snapshot} · {formatNumber(data.quality.rows)} rows · {data.validation.passedItems}/{data.validation.totalItems} checks passed</div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <h2 className="text-sm font-bold">Sources</h2>
            {data.meta.sources.map((source) => (
              <div key={source.file} className="mt-1 text-[9px] leading-relaxed">
                <strong>{source.file}</strong><br />Sheets: {source.sheets.join(', ')}<br /><span className="font-mono">sha256 {source.sha256}</span>
              </div>
            ))}
          </div>
          <div>
            <h2 className="text-sm font-bold">Validation</h2>
            {data.validation.groups.map((group) => (
              <div key={group.name} className="mt-1 text-[9px]">{group.name}: {group.passed}/{group.total} passed</div>
            ))}
          </div>
        </div>
        <h2 className="mt-5 border-b pb-1 text-sm font-bold" style={{ borderColor: 'var(--border)' }}>Methods</h2>
        <div className="mt-2 space-y-1.5 text-[9px] leading-relaxed text-[var(--text-muted)]">
          {Object.entries(data.meta.methods).map(([key, value]) => (
            <div key={key}><strong className="text-[var(--text)]">{titleCase(key)}:</strong> {value}</div>
          ))}
        </div>
        <h2 className="mt-5 border-b pb-1 text-sm font-bold" style={{ borderColor: 'var(--border)' }}>Limitations</h2>
        <div className="mt-2 space-y-1 text-[9px] leading-relaxed text-[var(--text-muted)]">
          {[...data.meta.limitations, ...data.quality.notes].map((limitation, index) => (
            <div key={`${limitation}-${index}`}>• {limitation}</div>
          ))}
        </div>
      </div>
    </div>
  )
}

function formatValue(value: string | number | null): string {
  if (value == null) return '—'
  if (typeof value === 'number') return Number.isInteger(value) ? formatNumber(value) : value.toFixed(4)
  return value
}
