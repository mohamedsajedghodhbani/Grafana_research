import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, ChevronDown, Filter, RotateCcw, Search, X } from 'lucide-react'
import { useApp } from '../state/app'
import { cn, formatNumber, titleCase } from '../lib/format'

function useClickOutside<T extends HTMLElement>(onOutside: () => void) {
  const ref = useRef<T>(null)
  useEffect(() => {
    function handler(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) onOutside()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onOutside])
  return ref
}

function MultiSelect({
  label,
  options,
  selected,
  onToggle,
  formatLabel = titleCase,
  width = 'w-56',
}: {
  label: string
  options: string[]
  selected: string[]
  onToggle: (value: string) => void
  formatLabel?: (value: string) => string
  width?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors',
          selected.length
            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300'
            : 'text-[var(--text-muted)] hover:text-[var(--text)]',
        )}
        style={{ borderColor: selected.length ? undefined : 'var(--border)', background: selected.length ? undefined : 'var(--surface)' }}
      >
        <span>{label}</span>
        {selected.length ? <span className="rounded-full bg-indigo-600 px-1.5 text-[10px] font-bold text-white">{selected.length}</span> : null}
        <ChevronDown size={13} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      {open ? (
        <div
          className={cn('absolute left-0 top-11 z-40 max-h-80 overflow-auto rounded-xl border p-1.5 shadow-lift', width)}
          style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
        >
          {options.map((option) => (
            <label
              key={option}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--surface-muted)]"
            >
              <input
                type="checkbox"
                checked={selected.includes(option)}
                onChange={() => onToggle(option)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="truncate">{formatLabel(option)}</span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function DatePreset({ label, months, max, onApply }: { label: string; months: number | null; max: string; onApply: (from: string, to: string) => void }) {
  return (
    <button
      type="button"
      className="rounded-lg px-2 py-1 text-[10px] font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
      onClick={() => {
        if (!months) {
          onApply('', '')
          return
        }
        const end = new Date(`${max}T00:00:00Z`)
        const start = new Date(end)
        start.setUTCMonth(start.getUTCMonth() - months)
        onApply(start.toISOString().slice(0, 10), max)
      }}
    >
      {label}
    </button>
  )
}

function ActiveChip({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-300">
      {children}
      <button type="button" onClick={onRemove} className="rounded-full p-0.5 hover:bg-indigo-200/60 dark:hover:bg-indigo-500/20">
        <X size={10} />
      </button>
    </span>
  )
}

export function FilterBar() {
  const { filters, setFilter, toggleFilter, resetFilters, activeFilterCount, filtered, options, dateBounds, data } = useApp()
  const [expanded, setExpanded] = useState(false)

  const chips: Array<{ key: string; label: string; remove: () => void }> = []
  filters.states.forEach((value) => chips.push({ key: `state-${value}`, label: `State: ${value}`, remove: () => toggleFilter('states', value) }))
  filters.types.forEach((value) => chips.push({ key: `type-${value}`, label: `Type: ${titleCase(value)}`, remove: () => toggleFilter('types', value) }))
  filters.priorities.forEach((value) => chips.push({ key: `priority-${value}`, label: `Priority: ${titleCase(value)}`, remove: () => toggleFilter('priorities', value) }))
  filters.associations.forEach((value) => chips.push({ key: `assoc-${value}`, label: value, remove: () => toggleFilter('associations', value) }))
  filters.domains.forEach((value) => chips.push({ key: `domain-${value}`, label: `Domain: ${titleCase(value)}`, remove: () => toggleFilter('domains', value) }))
  filters.tiers.forEach((value) => chips.push({ key: `tier-${value}`, label: `Complexity: ${value}`, remove: () => toggleFilter('tiers', value) }))
  if (filters.crossDomain !== 'all') chips.push({ key: 'cross', label: filters.crossDomain === 'cross' ? 'Cross-domain only' : 'Single-domain only', remove: () => setFilter('crossDomain', 'all') })
  if (filters.authorQuery) chips.push({ key: 'author', label: `Author: ${filters.authorQuery}`, remove: () => setFilter('authorQuery', '') })
  if (filters.from || filters.to)
    chips.push({
      key: 'dates',
      label: `${filters.from || dateBounds.min} → ${filters.to || dateBounds.max}`,
      remove: () => {
        setFilter('from', '')
        setFilter('to', '')
      },
    })

  return (
    <div className="no-print border-b bg-[var(--surface)]/90 backdrop-blur" style={{ borderColor: 'var(--border)' }}>
      <div className="mx-auto max-w-[1680px] px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
            <Filter size={13} className="text-indigo-600" />
            <span>{formatNumber(filtered.length)}</span>
            <span className="font-normal text-[var(--text-muted)]">of {formatNumber(data.issues.length)} issues</span>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="btn h-9 lg:hidden"
          >
            <CalendarDays size={13} /> Filters {activeFilterCount ? `(${activeFilterCount})` : ''}
          </button>

          <div className={cn('flex flex-wrap items-center gap-2', expanded ? 'flex' : 'hidden lg:flex')}>
            <div className="flex items-center gap-1 rounded-xl border px-1.5" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
              <CalendarDays size={13} className="ml-1 text-[var(--text-muted)]" />
              <input
                type="date"
                aria-label="From date"
                value={filters.from}
                min={dateBounds.min}
                max={dateBounds.max}
                onChange={(event) => setFilter('from', event.target.value)}
                className="h-8 bg-transparent px-1 text-[11px] outline-none"
              />
              <span className="text-[var(--text-muted)]">–</span>
              <input
                type="date"
                aria-label="To date"
                value={filters.to}
                min={dateBounds.min}
                max={dateBounds.max}
                onChange={(event) => setFilter('to', event.target.value)}
                className="h-8 bg-transparent px-1 text-[11px] outline-none"
              />
            </div>
            <div className="flex items-center rounded-xl border p-0.5" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
              <DatePreset label="All" months={null} max={dateBounds.max} onApply={(from, to) => { setFilter('from', from); setFilter('to', to) }} />
              <DatePreset label="12m" months={12} max={dateBounds.max} onApply={(from, to) => { setFilter('from', from); setFilter('to', to) }} />
              <DatePreset label="3y" months={36} max={dateBounds.max} onApply={(from, to) => { setFilter('from', from); setFilter('to', to) }} />
              <DatePreset label="5y" months={60} max={dateBounds.max} onApply={(from, to) => { setFilter('from', from); setFilter('to', to) }} />
            </div>

            <MultiSelect label="State" options={options.states} selected={filters.states} onToggle={(value) => toggleFilter('states', value)} width="w-40" />
            <MultiSelect label="Type" options={options.types} selected={filters.types} onToggle={(value) => toggleFilter('types', value)} />
            <MultiSelect label="Priority" options={options.priorities} selected={filters.priorities} onToggle={(value) => toggleFilter('priorities', value)} width="w-56" />
            <MultiSelect label="Association" options={options.associations} selected={filters.associations} onToggle={(value) => toggleFilter('associations', value)} width="w-44" />
            <MultiSelect label="Domain" options={options.domains} selected={filters.domains} onToggle={(value) => toggleFilter('domains', value)} width="w-52" />
            <MultiSelect label="Complexity" options={options.tiers} selected={filters.tiers} onToggle={(value) => toggleFilter('tiers', value)} width="w-40" />

            <div className="flex items-center rounded-xl border p-0.5" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
              {[
                { value: 'all', label: 'All' },
                { value: 'cross', label: 'Cross-domain' },
                { value: 'single', label: 'Single' },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFilter('crossDomain', option.value as typeof filters.crossDomain)}
                  className={cn(
                    'rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors',
                    filters.crossDomain === option.value ? 'bg-indigo-600 text-white' : 'text-[var(--text-muted)] hover:text-[var(--text)]',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={filters.authorQuery}
                onChange={(event) => setFilter('authorQuery', event.target.value)}
                placeholder="Author contains…"
                className="input h-9 w-44 pl-8"
              />
            </div>

            <button type="button" onClick={resetFilters} className="btn h-9" disabled={!activeFilterCount}>
              <RotateCcw size={13} /> Reset
            </button>
          </div>
        </div>

        {chips.length ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="label-caps">Active</span>
            {chips.map((chip) => (
              <ActiveChip key={chip.key} onRemove={chip.remove}>
                {chip.label}
              </ActiveChip>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
