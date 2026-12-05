import {
  BarChart3,
  CalendarRange,
  Database,
  Gauge,
  GitFork,
  Globe2,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Moon,
  Sigma,
  Sun,
  Table2,
  Tags,
  Users,
  X,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { FilterBar } from './FilterBar'
import { cn } from '../lib/format'
import { useApp } from '../state/app'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  description: string
}

const NAV: Array<{ section: string; items: NavItem[] }> = [
  {
    section: 'Overview',
    items: [
      { to: '/', label: 'Executive Overview', icon: LayoutDashboard, description: 'Dataset health, KPIs, and headline patterns' },
      { to: '/temporal', label: 'Temporal Analysis', icon: CalendarRange, description: 'Creation, closure, backlog, and seasonality' },
    ],
  },
  {
    section: 'Explore',
    items: [
      { to: '/issues', label: 'Issues & Classification', icon: Tags, description: 'Types, states, priorities, and label combinations' },
      { to: '/contributors', label: 'Contributors', icon: Users, description: 'Authors, associations, concentration, and engagement' },
      { to: '/complexity', label: 'Complexity', icon: Gauge, description: 'Complexity, resolution, and difficulty signals' },
      { to: '/domains', label: 'Domains', icon: Globe2, description: 'Domain coverage, cross-domain work, and combinations' },
      { to: '/sub-issues', label: 'Sub-Issues & Structure', icon: GitFork, description: 'Parent-child structure and completion' },
    ],
  },
  {
    section: 'Analyze',
    items: [
      { to: '/advanced', label: 'Advanced Statistics', icon: Sigma, description: 'Correlations, regression, box plots, outliers' },
      { to: '/insights', label: 'Insights & Findings', icon: Lightbulb, description: 'Deterministic, evidence-backed observations' },
      { to: '/explorer', label: 'Data Explorer', icon: Table2, description: 'Search, sort, filter, inspect, and export records' },
      { to: '/quality', label: 'Data Quality & Methods', icon: ShieldCheck, description: 'Validation, missingness, methods, limitations' },
    ],
  },
]

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light'
    const saved = window.localStorage.getItem('grafana-insights-theme')
    if (saved === 'light' || saved === 'dark') return saved
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    window.localStorage.setItem('grafana-insights-theme', theme)
  }, [theme])
  return { theme, setTheme }
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string
  description: string
  actions?: ReactNode
  eyebrow?: string
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? <div className="label-caps mb-1.5">{eyebrow}</div> : null}
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[var(--text-muted)] sm:text-[13px]">{description}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { data } = useApp()
  const meta = data.meta
  const { theme, setTheme } = useTheme()
  const allItems = NAV.flatMap((section) => section.items)
  const current = allItems.find((item) => item.to === location.pathname) ?? allItems[0]

  useEffect(() => {
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [location.pathname])

  return (
    <div className="min-h-screen">
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          'no-print',
          'fixed inset-y-0 left-0 z-50 flex w-64 transform flex-col border-r transition-transform duration-200 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b px-4" style={{ borderColor: 'var(--border)' }}>
          <NavLink to="/" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-teal-500 text-white shadow-sm">
              <BarChart3 size={18} strokeWidth={2.4} />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-bold tracking-tight">Grafana Issue Intelligence</div>
              <div className="text-[10px] font-medium text-[var(--text-muted)]">Analytics workspace</div>
            </div>
          </NavLink>
          <button type="button" className="btn-ghost rounded-lg p-1.5 lg:hidden" onClick={() => setMobileOpen(false)}>
            <X size={16} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {NAV.map((section) => (
            <div key={section.section} className="mb-5">
              <div className="label-caps mb-2 px-2">{section.section}</div>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[12px] font-medium transition-colors',
                          isActive
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300'
                            : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors',
                              isActive
                                ? 'border-indigo-200 bg-white text-indigo-600 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300'
                                : 'border-transparent bg-transparent text-[var(--text-muted)] group-hover:text-[var(--text)]',
                            )}
                          >
                            <Icon size={14} strokeWidth={2.1} />
                          </span>
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t p-3" style={{ borderColor: 'var(--border)' }}>
          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <Database size={13} className="text-teal-600" />
              Snapshot {meta.snapshot}
            </div>
            <div className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">
              {meta.counts.issues.toLocaleString()} issues · {meta.counts.authors.toLocaleString()} authors<br />
              2014–2026 · latest-state extract
            </div>
          </div>
          <div className="mt-2 px-1 text-[10px] text-[var(--text-muted)]">Built from the source Excel workbooks. No mock data.</div>
        </div>
      </aside>

      <div className="lg:pl-64 print:pl-0">
        <header className="no-print sticky top-0 z-30 border-b bg-[var(--bg)]/90 backdrop-blur" style={{ borderColor: 'var(--border)' }}>
          <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <button type="button" className="btn-ghost rounded-lg p-1.5 lg:hidden" onClick={() => setMobileOpen(true)}>
                <Menu size={17} />
              </button>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold">{current.label}</div>
                <div className="hidden truncate text-[10px] text-[var(--text-muted)] sm:block">{current.description}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold text-[var(--text-muted)] sm:inline-flex" style={{ borderColor: 'var(--border)' }}>
                <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                Verified against Summary
              </span>
              <button
                type="button"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="btn h-9 w-9 p-0"
                aria-label="Toggle theme"
                title="Toggle light/dark theme"
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              </button>
            </div>
          </div>
        </header>

        <FilterBar />

        <main className="mx-auto max-w-[1680px] px-4 py-5 sm:px-6 sm:py-6">
          <div key={location.pathname} className="page-enter">
            {children}
          </div>
          <footer className="no-print mt-10 flex flex-col justify-between gap-2 border-t py-5 text-[10px] text-[var(--text-muted)] sm:flex-row" style={{ borderColor: 'var(--border)' }}>
            <span>Grafana Issue Intelligence · snapshot {meta.snapshot} · analytics computed deterministically from the source workbooks.</span>
            <span>Correlation is not causation. Read methods and limitations before acting on a finding.</span>
          </footer>
        </main>
      </div>
    </div>
  )
}
