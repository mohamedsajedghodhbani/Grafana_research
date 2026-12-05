import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  ExternalLink,
  Search,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react'
import { PageHeader } from '../components/Layout'
import { Badge, Card, EmptyState, SampleWarning } from '../components/ui'
import { PALETTE, tierColor, typeColor } from '../lib/colors'
import { downloadText, formatDate, formatDateTime, formatDays, formatNumber, titleCase } from '../lib/format'
import { useApp } from '../state/app'
import type { Issue } from '../types'

interface ColumnDef {
  key: keyof Issue | 'actions'
  label: string
  width?: string
  align?: 'left' | 'right'
  render: (row: Issue) => React.ReactNode
  sortValue?: (row: Issue) => string | number | null
  defaultVisible: boolean
}

const PAGE_SIZES = [25, 50, 100, 250]

export function Explorer() {
  const { filtered, data, filters, activeFilterCount, resetFilters } = useApp()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<{ key: keyof Issue; direction: 'asc' | 'desc' }>({ key: 'created_at', direction: 'desc' })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [selected, setSelected] = useState<Issue | null>(null)
  const [columnMenu, setColumnMenu] = useState(false)
  const [visible, setVisible] = useState<Record<string, boolean>>({
    number: true,
    title: true,
    state: true,
    primary_type: true,
    primary_priority: true,
    author: true,
    created_at: true,
    days_to_close: true,
    comments: true,
    reactions_total: true,
    complexity_tier: true,
    primary_domain: true,
  })

  useEffect(() => {
    setPage(1)
  }, [search, pageSize, filtered, sort])

  const columns: ColumnDef[] = useMemo(
    () => [
      {
        key: 'number',
        label: '#',
        width: 'w-20',
        render: (row) => <span className="font-mono text-[10px] text-[var(--text-muted)]">{row.number}</span>,
        sortValue: (row) => row.number,
        defaultVisible: true,
      },
      {
        key: 'title',
        label: 'Title',
        width: 'min-w-[280px]',
        render: (row) => (
          <span className="block max-w-[420px] truncate font-medium" title={row.title}>
            {row.title}
          </span>
        ),
        sortValue: (row) => row.title.toLowerCase(),
        defaultVisible: true,
      },
      {
        key: 'state',
        label: 'State',
        render: (row) => (
          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${row.state === 'closed' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'}`}>{row.state}</span>
        ),
        sortValue: (row) => row.state,
        defaultVisible: true,
      },
      {
        key: 'primary_type',
        label: 'Type',
        render: (row) => (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px]">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: typeColor(row.primary_type) }} />
            {titleCase(row.primary_type)}
          </span>
        ),
        sortValue: (row) => row.primary_type,
        defaultVisible: true,
      },
      {
        key: 'primary_priority',
        label: 'Priority',
        render: (row) => <span className="text-[11px]">{titleCase(row.primary_priority)}</span>,
        sortValue: (row) => row.primary_priority,
        defaultVisible: true,
      },
      {
        key: 'author',
        label: 'Author',
        render: (row) => <span className="text-[11px]">{row.author}</span>,
        sortValue: (row) => row.author.toLowerCase(),
        defaultVisible: true,
      },
      {
        key: 'author_association',
        label: 'Association',
        render: (row) => <span className="text-[10px] text-[var(--text-muted)]">{row.author_association}</span>,
        sortValue: (row) => row.author_association,
        defaultVisible: false,
      },
      {
        key: 'created_at',
        label: 'Created',
        render: (row) => <span className="whitespace-nowrap text-[11px]">{formatDate(row.created_at)}</span>,
        sortValue: (row) => row.created_at,
        defaultVisible: true,
      },
      {
        key: 'closed_at',
        label: 'Closed',
        render: (row) => <span className="whitespace-nowrap text-[11px]">{formatDate(row.closed_at)}</span>,
        sortValue: (row) => row.closed_at ?? '',
        defaultVisible: false,
      },
      {
        key: 'days_to_close',
        label: 'Resolution',
        align: 'right',
        render: (row) => <span className="tabular-nums">{formatDays(row.days_to_close)}</span>,
        sortValue: (row) => row.days_to_close,
        defaultVisible: true,
      },
      {
        key: 'comments',
        label: 'Comments',
        align: 'right',
        render: (row) => <span className="tabular-nums">{formatNumber(row.comments)}</span>,
        sortValue: (row) => row.comments,
        defaultVisible: true,
      },
      {
        key: 'reactions_total',
        label: 'Reactions',
        align: 'right',
        render: (row) => <span className="tabular-nums">{formatNumber(row.reactions_total)}</span>,
        sortValue: (row) => row.reactions_total,
        defaultVisible: true,
      },
      {
        key: 'n_labels',
        label: 'Labels',
        align: 'right',
        render: (row) => <span className="tabular-nums">{formatNumber(row.n_labels)}</span>,
        sortValue: (row) => row.n_labels,
        defaultVisible: false,
      },
      {
        key: 'primary_domain',
        label: 'Domain',
        render: (row) => <span className="whitespace-nowrap text-[11px]">{titleCase(row.primary_domain)}</span>,
        sortValue: (row) => row.primary_domain,
        defaultVisible: true,
      },
      {
        key: 'n_domains',
        label: 'Domains',
        align: 'right',
        render: (row) => <span className="tabular-nums">{formatNumber(row.n_domains)}</span>,
        sortValue: (row) => row.n_domains,
        defaultVisible: false,
      },
      {
        key: 'complexity_score',
        label: 'Complexity',
        align: 'right',
        render: (row) => <span className="tabular-nums">{formatNumber(row.complexity_score, 1)}</span>,
        sortValue: (row) => row.complexity_score,
        defaultVisible: false,
      },
      {
        key: 'complexity_tier',
        label: 'Tier',
        render: (row) => (
          <span className="inline-flex items-center gap-1.5 text-[11px] capitalize">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: tierColor(row.complexity_tier) }} />
            {row.complexity_tier}
          </span>
        ),
        sortValue: (row) => row.complexity_tier,
        defaultVisible: true,
      },
      {
        key: 'sub_issues_total',
        label: 'Children',
        align: 'right',
        render: (row) => <span className="tabular-nums">{row.has_sub_issues ? `${formatNumber(row.sub_issues_completed)}/${formatNumber(row.sub_issues_total)}` : '—'}</span>,
        sortValue: (row) => row.sub_issues_total,
        defaultVisible: false,
      },
      {
        key: 'checklist_total',
        label: 'Checklist',
        align: 'right',
        render: (row) => <span className="tabular-nums">{row.checklist_total ? `${formatNumber(row.checklist_done)}/${formatNumber(row.checklist_total)}` : '—'}</span>,
        sortValue: (row) => row.checklist_total,
        defaultVisible: false,
      },
      {
        key: 'body_words',
        label: 'Words',
        align: 'right',
        render: (row) => <span className="tabular-nums">{formatNumber(row.body_words)}</span>,
        sortValue: (row) => row.body_words,
        defaultVisible: false,
      },
      {
        key: 'actions',
        label: '',
        align: 'right',
        render: (row) => (
          <button type="button" className="btn-ghost rounded-lg p-1 text-[var(--text-muted)] hover:text-indigo-600" onClick={(event) => { event.stopPropagation(); setSelected(row) }} title="Inspect record">
            <ExternalLink size={12} />
          </button>
        ),
        defaultVisible: true,
      },
    ],
    [],
  )

  const searched = useMemo(() => {
    let rows = filtered
    if (search) {
      const term = search.toLowerCase()
      rows = rows.filter((row) =>
        [row.title, String(row.number), row.author, row.primary_type, row.primary_domain, row.labels ?? '', row.keyword_domains ?? '', row.areas ?? '']
          .join(' ')
          .toLowerCase()
          .includes(term),
      )
    }
    return rows
  }, [filtered, search])

  const sorted = useMemo(() => {
    const column = columns.find((item) => item.key === sort.key)
    if (!column?.sortValue) return searched
    const getter = column.sortValue
    return [...searched].sort((a, b) => {
      const av = getter(a)
      const bv = getter(b)
      if (av == null && bv == null) return 0
      if (av == null) return 1
      if (bv == null) return -1
      const result = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv))
      return sort.direction === 'asc' ? result : -result
    })
  }, [searched, sort, columns])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, pageCount)
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize)
  const visibleColumns = columns.filter((column) => column.key === 'title' || visible[column.key] !== false)

  const toggleSort = (key: keyof Issue) => {
    setSort((current) => (current.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' }))
  }

  const exportRows = (rows: Issue[]) => {
    const keys: Array<keyof Issue> = [
      'number', 'title', 'state', 'state_reason', 'author', 'author_association', 'created_at', 'closed_at', 'days_to_close',
      'comments', 'reactions_total', 'labels', 'n_labels', 'type', 'primary_type', 'areas', 'datasources', 'priority', 'primary_priority',
      'keyword_domains', 'domains_all', 'n_domains', 'is_cross_domain', 'primary_domain', 'title_len', 'body_len', 'body_words',
      'code_blocks', 'n_images', 'n_urls', 'has_stack_trace', 'n_versions_mentioned', 'n_issue_refs', 'has_sub_issues', 'sub_issues_total',
      'sub_issues_completed', 'is_sub_issue', 'parent_number', 'checklist_total', 'checklist_done', 'complexity_score', 'complexity_tier',
      'created_year', 'created_month', 'closed_year', 'age_days', 'url',
    ]
    const escape = (value: unknown) => {
      const text = value == null ? '' : String(value)
      return `"${text.replace(/"/g, '""')}"`
    }
    const lines = [keys.join(',')]
    for (const row of rows) {
      lines.push(keys.map((key) => escape(row[key])).join(','))
    }
    downloadText(`grafana-issues-${data.snapshot}-${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv;charset=utf-8')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Detailed Data Explorer"
        title="Inspect, search, sort, and export the underlying records"
        description="The explorer operates on the same filtered population as every other page. Search is a full-text match over title, number, author, labels, and domains. Export writes the current search and sort order, not just the visible page."
        actions={
          <>
            <Badge tone="slate">{formatNumber(sorted.length)} matching rows</Badge>
            {activeFilterCount ? <Badge tone="indigo">{activeFilterCount} filters</Badge> : null}
            <button type="button" className="btn h-8" onClick={() => exportRows(sorted)}>
              <ArrowDownToLine size={13} /> Export CSV ({formatNumber(sorted.length)})
            </button>
          </>
        }
      />

      {filtered.length < 30 ? <div className="mb-4"><SampleWarning n={filtered.length}>Export still works, but very small populations should not be over-interpreted.</SampleWarning></div> : null}

      <Card className="overflow-visible">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3" style={{ borderColor: 'var(--border)' }}>
          <div className="relative min-w-[220px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, number, author, labels, domain…" className="input h-9 pl-8" />
          </div>
          {search ? (
            <button type="button" className="btn h-9" onClick={() => setSearch('')}>
              <X size={13} /> Clear search
            </button>
          ) : null}
          {activeFilterCount ? (
            <button type="button" className="btn h-9" onClick={resetFilters}>
              <SlidersHorizontal size={13} /> Reset all filters
            </button>
          ) : null}
          <div className="relative">
            <button type="button" className={`btn h-9 ${columnMenu ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300' : ''}`} onClick={() => setColumnMenu((value) => !value)}>
              <Columns3 size={13} /> Columns
            </button>
            {columnMenu ? (
              <>
                <button type="button" className="fixed inset-0 z-30 cursor-default" aria-label="Close column menu" onClick={() => setColumnMenu(false)} />
                <div className="absolute right-0 top-11 z-40 max-h-80 w-64 overflow-auto rounded-xl border p-2 shadow-lift" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
                  <div className="mb-1 flex items-center justify-between px-1">
                    <span className="label-caps">Visible columns</span>
                    <button type="button" className="text-[10px] font-semibold text-indigo-600" onClick={() => setVisible(Object.fromEntries(columns.map((column) => [column.key, true])))}>All</button>
                  </div>
                  {columns.filter((column) => column.key !== 'title' && column.key !== 'actions').map((column) => (
                    <label key={column.key} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[11px] hover:bg-[var(--surface-muted)]">
                      <input type="checkbox" checked={visible[column.key] !== false} onChange={() => setVisible((current) => ({ ...current, [column.key]: current[column.key] === false }))} className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600" />
                      {column.label}
                    </label>
                  ))}
                </div>
              </>
            ) : null}
          </div>
          <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))} className="input h-9 w-auto">
            {PAGE_SIZES.map((size) => <option key={size} value={size}>{size} / page</option>)}
          </select>
          <div className="flex items-center gap-1">
            <button type="button" className="btn h-9 w-9 p-0" disabled={safePage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={14} /></button>
            <span className="px-1 text-[11px] tabular-nums text-[var(--text-muted)]">{safePage} / {pageCount}</span>
            <button type="button" className="btn h-9 w-9 p-0" disabled={safePage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}><ChevronRight size={14} /></button>
          </div>
        </div>

        <div className="max-h-[640px] overflow-auto">
          {pageRows.length ? (
            <table className="w-full">
              <thead className="sticky top-0 z-10" style={{ background: 'var(--surface)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  {visibleColumns.map((column) => (
                    <th key={column.key} className={`${column.align === 'right' ? 'text-right' : 'text-left'} table-head ${column.width ?? ''}`}>
                      {column.sortValue ? (
                        <button type="button" className="inline-flex items-center gap-1 hover:text-[var(--text)]" onClick={() => toggleSort(column.key as keyof Issue)}>
                          {column.label}
                          <ArrowUpDown size={10} className={sort.key === column.key ? 'text-indigo-600' : 'opacity-40'} />
                        </button>
                      ) : column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.id} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-[var(--surface-muted)]" style={{ borderColor: 'var(--border)' }} onClick={() => setSelected(row)}>
                    {visibleColumns.map((column) => (
                      <td key={column.key} className={`${column.align === 'right' ? 'text-right' : 'text-left'} table-cell`}>{column.render(row)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-6">
              <EmptyState title="No matching records" message="No issues match the current global filters and search term. Clear the search or reset filters to widen the population." action={<button type="button" className="btn" onClick={() => { setSearch(''); resetFilters() }}>Reset search and filters</button>} />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-[10px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border)' }}>
          <span>Showing {formatNumber((safePage - 1) * pageSize + 1)}–{formatNumber(Math.min(sorted.length, safePage * pageSize))} of {formatNumber(sorted.length)} matching records.</span>
          <span>Sorted by {columns.find((column) => column.key === sort.key)?.label ?? sort.key} ({sort.direction}). Click a column header to change.</span>
        </div>
      </Card>

      <div className="mt-4 grid gap-3 text-[10px] leading-relaxed text-[var(--text-muted)] sm:grid-cols-3">
        <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
          <strong className="text-[var(--text)]">Global filters apply.</strong> Date filters match creation date. State, type, priority, association, domain, complexity, cross-domain, and author filters all carry over from the filter bar.
        </div>
        <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
          <strong className="text-[var(--text)]">CSV is reproducible.</strong> The export includes 47 source and derived fields for every matching row, using the current search and sort order. It is not a page-only export.
        </div>
        <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
          <strong className="text-[var(--text)]">Missing values are shown as —.</strong> Empty text fields are not zero. Review the Data Quality page before treating missing fields as substantive categories.
        </div>
      </div>

      {selected ? <RowDetail issue={selected} onClose={() => setSelected(null)} /> : null}
    </div>
  )
}

function RowDetail({ issue, onClose }: { issue: Issue; onClose: () => void }) {
  useEffect(() => {
    function handler(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  const groups: Array<{ title: string; fields: Array<[string, React.ReactNode]> }> = [
    {
      title: 'Identity and status',
      fields: [
        ['Issue number', <a href={issue.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">#{issue.number} ↗</a>],
        ['State', issue.state],
        ['State reason', issue.state_reason ?? '—'],
        ['Author', issue.author],
        ['Association', issue.author_association],
        ['Created', formatDateTime(issue.created_at)],
        ['Updated', formatDateTime(issue.updated_at)],
        ['Closed', formatDateTime(issue.closed_at)],
        ['Resolution', formatDays(issue.days_to_close)],
        ['Locked', issue.locked ? 'Yes' : 'No'],
      ],
    },
    {
      title: 'Classification',
      fields: [
        ['Type labels', issue.type ?? '—'],
        ['Primary type', titleCase(issue.primary_type)],
        ['Areas', issue.areas ?? '—'],
        ['Datasources', issue.datasources ?? '—'],
        ['Priority labels', issue.priority ?? '—'],
        ['Primary priority', titleCase(issue.primary_priority)],
        ['Labels', issue.labels ?? '—'],
        ['Label count', formatNumber(issue.n_labels)],
      ],
    },
    {
      title: 'Domains and text',
      fields: [
        ['Normalized domains', issue.keyword_domains ?? '—'],
        ['All domain tokens', issue.domains_all ?? '—'],
        ['Primary domain', issue.primary_domain],
        ['Domain count', formatNumber(issue.n_domains)],
        ['Cross-domain', issue.is_cross_domain ? 'Yes' : 'No'],
        ['Title length', formatNumber(issue.title_len)],
        ['Body length', formatNumber(issue.body_len)],
        ['Body words', formatNumber(issue.body_words)],
        ['Code blocks', formatNumber(issue.code_blocks)],
        ['URLs', formatNumber(issue.n_urls)],
        ['Stack trace', issue.has_stack_trace ? 'Yes' : 'No'],
      ],
    },
    {
      title: 'Engagement and structure',
      fields: [
        ['Comments', formatNumber(issue.comments)],
        ['Reactions', formatNumber(issue.reactions_total)],
        ['Has sub-issues', issue.has_sub_issues ? 'Yes' : 'No'],
        ['Sub-issues', issue.has_sub_issues ? `${formatNumber(issue.sub_issues_completed)} / ${formatNumber(issue.sub_issues_total)} complete` : '—'],
        ['Is sub-issue', issue.is_sub_issue ? 'Yes' : 'No'],
        ['Parent number', issue.parent_number ?? '—'],
        ['Checklist', issue.checklist_total ? `${formatNumber(issue.checklist_done)} / ${formatNumber(issue.checklist_total)}` : '—'],
        ['Is split', issue.is_split ? 'Yes' : 'No'],
        ['Complexity score', formatNumber(issue.complexity_score, 2)],
        ['Complexity tier', issue.complexity_tier],
      ],
    },
  ]

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border bg-[var(--surface)] shadow-lift sm:rounded-2xl" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
          <div className="min-w-0">
            <div className="label-caps">Issue detail · #{issue.number}</div>
            <h3 className="mt-1 text-sm font-semibold leading-snug">{issue.title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)]">
              <span className={`rounded-full px-1.5 py-0.5 font-semibold ${issue.state === 'closed' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'}`}>{issue.state}</span>
              <span>{titleCase(issue.primary_type)}</span>
              <span>·</span>
              <span>{issue.author}</span>
              <span>·</span>
              <span>{formatDate(issue.created_at)}</span>
            </div>
          </div>
          <button type="button" className="btn h-8 w-8 shrink-0 p-0" onClick={onClose} aria-label="Close detail"><X size={14} /></button>
        </div>
        <div className="overflow-auto px-5 py-4">
          {groups.map((group) => (
            <div key={group.title} className="mb-4 last:mb-0">
              <div className="label-caps mb-1.5">{group.title}</div>
              <dl className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
                {group.fields.map(([label, value]) => (
                  <div key={label} className="flex items-start justify-between gap-3 border-b py-1 last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <dt className="shrink-0 text-[10px] text-[var(--text-muted)]">{label}</dt>
                    <dd className="break-words text-right text-[11px] font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t px-5 py-3" style={{ borderColor: 'var(--border)' }}>
          <span className="text-[10px] text-[var(--text-muted)]">Press Esc to close. All fields come directly from the preprocessed extract.</span>
          <a href={issue.url} target="_blank" rel="noreferrer" className="btn btn-primary h-8">Open on GitHub ↗</a>
        </div>
      </div>
    </div>
  )
}
