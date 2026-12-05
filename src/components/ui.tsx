import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../lib/format'

export function Card({
  children,
  className,
  muted = false,
}: {
  children: ReactNode
  className?: string
  muted?: boolean
}) {
  return <div className={cn(muted ? 'card-muted' : 'card', className)}>{children}</div>
}

export function ChartCard({
  title,
  description,
  action,
  children,
  footer,
  className,
  bodyClassName,
}: {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
  footer?: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <Card className={cn('flex min-w-0 flex-col', className)}>
      <div className="flex items-start justify-between gap-3 border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
          {description ? <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className={cn('min-h-0 flex-1 p-4', bodyClassName)}>{children}</div>
      {footer ? (
        <div className="border-t px-5 py-3 text-[11px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border)' }}>
          {footer}
        </div>
      ) : null}
    </Card>
  )
}

const KPI_TONES: Record<string, string> = {
  indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300',
  teal: 'bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
  rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
  sky: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  slate: 'bg-slate-100 text-slate-700 dark:bg-slate-500/10 dark:text-slate-300',
}

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'indigo',
  footer,
}: {
  label: string
  value: ReactNode
  hint?: string
  icon?: LucideIcon
  tone?: keyof typeof KPI_TONES
  footer?: ReactNode
}) {
  return (
    <Card className="group relative overflow-hidden p-4 transition-shadow hover:shadow-lift">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="label-caps">{label}</div>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
          {hint ? <div className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">{hint}</div> : null}
        </div>
        {Icon ? (
          <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', KPI_TONES[tone])}>
            <Icon size={17} strokeWidth={2} />
          </div>
        ) : null}
      </div>
      {footer ? <div className="mt-3 border-t pt-2 text-[11px] text-[var(--text-muted)]" style={{ borderColor: 'var(--border)' }}>{footer}</div> : null}
    </Card>
  )
}

export function Badge({
  children,
  tone = 'slate',
  className,
}: {
  children: ReactNode
  tone?: 'slate' | 'indigo' | 'teal' | 'amber' | 'rose' | 'sky' | 'emerald'
  className?: string
}) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-500/10 dark:text-slate-300',
    indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300',
    teal: 'bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
    sky: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  }
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold', tones[tone], className)}>{children}</span>
}

export function EmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed p-8 text-center" style={{ borderColor: 'var(--border)' }}>
      <div className="text-sm font-semibold">{title}</div>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">{message}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function SampleWarning({ n, children }: { n: number; children?: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
      <span className="mt-0.5 font-bold">!</span>
      <div>
        <span className="font-semibold">Small sample ({n.toLocaleString()} records).</span>{' '}
        {children ?? 'Treat percentages and medians as indicative; confidence intervals would be wide.'}
      </div>
    </div>
  )
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
}: {
  options: Array<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
  size?: 'sm' | 'xs'
}) {
  return (
    <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: 'var(--border)', background: 'var(--surface-muted)' }}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-md font-semibold transition-colors',
            size === 'xs' ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[11px]',
            value === option.value
              ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function ProgressBar({ value, tone = 'indigo', className }: { value: number; tone?: 'indigo' | 'teal' | 'amber' | 'rose'; className?: string }) {
  const colors: Record<string, string> = {
    indigo: 'bg-indigo-600',
    teal: 'bg-teal-600',
    amber: 'bg-amber-500',
    rose: 'bg-rose-600',
  }
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700', className)}>
      <div className={cn('h-full rounded-full', colors[tone])} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function StatRow({ label, value, tone }: { label: string; value: ReactNode; tone?: 'rose' | 'amber' | 'teal' }) {
  const color = tone === 'rose' ? 'text-rose-600 dark:text-rose-400' : tone === 'amber' ? 'text-amber-600 dark:text-amber-400' : tone === 'teal' ? 'text-teal-600 dark:text-teal-400' : ''
  return (
    <div className="flex items-baseline justify-between gap-3 border-b py-1.5 last:border-0" style={{ borderColor: 'var(--border)' }}>
      <span className="text-[11px] text-[var(--text-muted)]">{label}</span>
      <span className={cn('text-xs font-semibold tabular-nums', color)}>{value}</span>
    </div>
  )
}
