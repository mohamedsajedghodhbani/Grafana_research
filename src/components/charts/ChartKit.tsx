import { useState, type ReactNode } from 'react'
import { ResponsiveContainer } from 'recharts'
import { divergingColor, PALETTE } from '../../lib/colors'
import { formatDays, formatNumber } from '../../lib/format'
import type { BoxStats } from '../../lib/stats'

export const AXIS_PROPS = {
  tick: { fill: 'var(--chart-tick)', fontSize: 10 },
  stroke: 'var(--chart-grid)',
  tickLine: false,
  axisLine: { stroke: 'var(--chart-grid)' },
}

export const GRID_PROPS = {
  stroke: 'var(--chart-grid)',
  strokeDasharray: '3 3',
  vertical: false,
}

export function ChartTooltip({
  active,
  payload,
  label,
  formatter,
  labelFormatter,
}: {
  active?: boolean
  payload?: Array<{ name?: string; value?: number | string; color?: string; dataKey?: string; payload?: Record<string, unknown> }>
  label?: string | number
  formatter?: (value: number | string, name: string, entry: Record<string, unknown> | undefined) => string
  labelFormatter?: (label: string | number | undefined) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div
      className="min-w-[160px] rounded-xl border px-3 py-2 text-[11px] shadow-lift"
      style={{ borderColor: 'var(--border)', background: 'var(--chart-tooltip-bg)' }}
    >
      <div className="mb-1.5 font-semibold">{labelFormatter ? labelFormatter(label) : label}</div>
      <div className="space-y-1">
        {payload.map((entry, index) => (
          <div key={`${entry.dataKey ?? entry.name ?? index}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
              <span className="h-2 w-2 rounded-sm" style={{ background: entry.color ?? PALETTE.slate }} />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums">
              {formatter && entry.value != null
                ? formatter(entry.value, String(entry.name ?? ''), entry.payload)
                : typeof entry.value === 'number'
                  ? formatNumber(entry.value, Number.isInteger(entry.value) ? 0 : 2)
                  : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ChartEmpty({ message = 'No records match the current filters.' }: { message?: string }) {
  return (
    <div className="flex h-[260px] flex-col items-center justify-center text-center">
      <div className="text-2xl opacity-20">∅</div>
      <div className="mt-1 text-xs font-semibold">No data to display</div>
      <div className="mt-0.5 max-w-xs text-[11px] text-[var(--text-muted)]">{message}</div>
    </div>
  )
}

export function ChartFrame({
  height = 280,
  children,
  empty,
}: {
  height?: number
  children: ReactNode
  empty?: boolean
}) {
  if (empty) return <ChartEmpty />
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children as React.ReactElement}
      </ResponsiveContainer>
    </div>
  )
}

export function LegendDot({ color, label, value }: { color: string; label: string; value?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {label}
      {value ? <span className="font-semibold text-[var(--text)]">{value}</span> : null}
    </span>
  )
}

export interface BoxGroup {
  key: string
  label: string
  color: string
  box: BoxStats | null
}

export function BoxPlot({ groups, height = 340, logScale = true }: { groups: BoxGroup[]; height?: number; logScale?: boolean }) {
  const [active, setActive] = useState<number | null>(null)
  const valid = groups.filter((group) => group.box != null)
  if (!valid.length) return <ChartEmpty />
  const width = 900
  const margin = { top: 20, right: 20, bottom: 40, left: 54 }
  const plotWidth = width - margin.left - margin.right
  const plotHeight = height - margin.top - margin.bottom
  const values = valid.flatMap((group) => [group.box!.whiskerLow, group.box!.whiskerHigh])
  const rawMin = Math.max(0, Math.min(...values))
  const rawMax = Math.max(...values)
  const transform = (value: number) => (logScale ? Math.log10(value + 1) : value)
  const minT = transform(rawMin)
  const maxT = transform(rawMax)
  const y = (value: number) => margin.top + plotHeight - ((transform(value) - minT) / Math.max(1e-9, maxT - minT)) * plotHeight
  const ticks = logScale ? [0, 1, 7, 30, 90, 365, 730, 1825].filter((value) => value >= rawMin && value <= rawMax) : [rawMin, (rawMin + rawMax) / 2, rawMax]
  const slot = plotWidth / valid.length
  const boxWidth = Math.min(54, slot * 0.5)

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Box plot of resolution time">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} stroke="var(--chart-grid)" strokeDasharray="3 3" />
            <text x={margin.left - 8} y={y(tick) + 3} textAnchor="end" fontSize="9" fill="var(--chart-tick)">
              {formatDays(tick, 0)}
            </text>
          </g>
        ))}
        {valid.map((group, index) => {
          const box = group.box!
          const cx = margin.left + slot * (index + 0.5)
          const isActive = active === index
          return (
            <g
              key={group.key}
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
              style={{ cursor: 'crosshair' }}
            >
              <rect x={cx - slot / 2} y={margin.top} width={slot} height={plotHeight} fill={isActive ? 'rgba(99,102,241,0.06)' : 'transparent'} />
              <line x1={cx} x2={cx} y1={y(box.whiskerLow)} y2={y(box.whiskerHigh)} stroke={group.color} strokeWidth={1.5} />
              <line x1={cx - boxWidth / 2} x2={cx + boxWidth / 2} y1={y(box.whiskerLow)} y2={y(box.whiskerLow)} stroke={group.color} strokeWidth={1.5} />
              <line x1={cx - boxWidth / 2} x2={cx + boxWidth / 2} y1={y(box.whiskerHigh)} y2={y(box.whiskerHigh)} stroke={group.color} strokeWidth={1.5} />
              <rect
                x={cx - boxWidth / 2}
                y={y(box.q3)}
                width={boxWidth}
                height={Math.max(2, y(box.q1) - y(box.q3))}
                fill={group.color}
                fillOpacity={isActive ? 0.28 : 0.16}
                stroke={group.color}
                strokeWidth={1.5}
                rx={3}
              />
              <line x1={cx - boxWidth / 2} x2={cx + boxWidth / 2} y1={y(box.median)} y2={y(box.median)} stroke={group.color} strokeWidth={2.5} />
              <text x={cx} y={height - 18} textAnchor="middle" fontSize="10" fill="var(--text)" fontWeight={600}>
                {group.label}
              </text>
              <text x={cx} y={height - 5} textAnchor="middle" fontSize="8.5" fill="var(--chart-tick)">
                n={formatNumber(box.n)}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="mt-1 flex min-h-[30px] flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[var(--text-muted)]">
        {active != null ? (
          <>
            <span className="font-semibold text-[var(--text)]">{valid[active].label}</span>
            <span>median {formatDays(valid[active].box!.median)}</span>
            <span>p25 {formatDays(valid[active].box!.q1)}</span>
            <span>p75 {formatDays(valid[active].box!.q3)}</span>
            <span>whiskers {formatDays(valid[active].box!.whiskerLow)}–{formatDays(valid[active].box!.whiskerHigh)}</span>
            <span>{valid[active].box!.outliers.toLocaleString()} outliers</span>
          </>
        ) : (
          <span>Hover a box for exact quartiles. Whiskers extend to 1.5 × IQR; points beyond are outliers.</span>
        )}
      </div>
    </div>
  )
}

export function CorrelationHeatmap({
  labels,
  values,
  nValues,
}: {
  labels: string[]
  values: number[][]
  nValues?: number[][]
}) {
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null)
  return (
    <div>
      <div className="overflow-x-auto">
        <div className="inline-grid gap-0.5" style={{ gridTemplateColumns: `120px repeat(${labels.length}, minmax(38px, 1fr))` }}>
          <div />
          {labels.map((label) => (
            <div key={label} className="flex h-16 items-end justify-center pb-1">
              <span className="max-h-16 origin-bottom -rotate-45 whitespace-nowrap text-[9px] font-medium text-[var(--text-muted)]">{label}</span>
            </div>
          ))}
          {labels.map((rowLabel, rowIndex) => (
            <div key={rowLabel} className="contents">
              <div className="flex h-9 items-center justify-end pr-2 text-[9px] font-medium text-[var(--text-muted)]">{rowLabel}</div>
              {labels.map((colLabel, colIndex) => {
                const value = values[rowIndex]?.[colIndex] ?? 0
                const isHover = hover?.row === rowIndex && hover?.col === colIndex
                return (
                  <div
                    key={`${rowIndex}-${colIndex}`}
                    className="flex h-9 items-center justify-center rounded-sm text-[9px] font-semibold transition-transform"
                    style={{
                      background: divergingColor(value),
                      color: Math.abs(value) > 0.55 ? '#ffffff' : 'var(--text)',
                      transform: isHover ? 'scale(1.08)' : undefined,
                      zIndex: isHover ? 2 : 1,
                    }}
                    onMouseEnter={() => setHover({ row: rowIndex, col: colIndex })}
                    onMouseLeave={() => setHover(null)}
                    title={`${rowLabel} × ${colLabel}: r = ${value.toFixed(3)}${nValues ? ` (n=${nValues[rowIndex][colIndex]})` : ''}`}
                  >
                    {value.toFixed(2)}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
        <div className="flex items-center gap-2">
          <span>-1</span>
          <div className="h-2 w-32 rounded-full" style={{ background: 'linear-gradient(90deg, rgba(225,29,72,0.9), rgba(225,29,72,0.08), rgba(79,70,229,0.08), rgba(79,70,229,0.9))' }} />
          <span>+1</span>
        </div>
        <span>{hover ? `${labels[hover.row]} × ${labels[hover.col]}: ${values[hover.row][hover.col].toFixed(3)}` : 'Hover a cell for the exact coefficient.'}</span>
      </div>
    </div>
  )
}

export function HeatmapGrid({
  rows,
  columns,
  values,
  format = (value: number) => formatNumber(value),
  color = PALETTE.indigo,
  rowWidth = 56,
}: {
  rows: string[]
  columns: string[]
  values: number[][]
  format?: (value: number) => string
  color?: string
  rowWidth?: number
}) {
  const max = Math.max(1, ...values.flat())
  return (
    <div className="overflow-x-auto">
      <div className="inline-grid gap-0.5" style={{ gridTemplateColumns: `${rowWidth}px repeat(${columns.length}, minmax(34px, 1fr))` }}>
        <div />
        {columns.map((column) => (
          <div key={column} className="pb-1 text-center text-[9px] font-medium text-[var(--text-muted)]">{column}</div>
        ))}
        {rows.map((row, rowIndex) => (
          <div key={row} className="contents">
            <div className="flex h-7 items-center justify-end pr-2 text-[9px] font-medium text-[var(--text-muted)]">{row}</div>
            {columns.map((column, colIndex) => {
              const value = values[rowIndex]?.[colIndex] ?? 0
              const ratio = max > 0 ? value / max : 0
              return (
                <div
                  key={`${row}-${column}`}
                  className="flex h-7 items-center justify-center rounded-sm text-[9px] font-semibold"
                  style={{ background: ratio === 0 ? 'var(--surface-muted)' : `${color}${Math.max(18, Math.round(ratio * 88)).toString(16).padStart(2, '0')}`, color: ratio > 0.55 ? '#fff' : 'var(--text)' }}
                  title={`${row} · ${column}: ${format(value)}`}
                >
                  {value ? format(value) : ''}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

export interface ParallelAxis {
  key: string
  label: string
  min: number
  max: number
  format: (value: number) => string
}

export function ParallelCoordinates({
  axes,
  rows,
  colorFor,
  height = 340,
  maxRows = 220,
}: {
  axes: ParallelAxis[]
  rows: Array<{ values: number[]; color: string; label?: string }>
  colorFor?: (row: { values: number[]; color: string }) => string
  height?: number
  maxRows?: number
}) {
  const sampled = rows.length > maxRows ? rows.filter((_, index) => index % Math.ceil(rows.length / maxRows) === 0).slice(0, maxRows) : rows
  if (!axes.length || !sampled.length) return <ChartEmpty />
  const width = 900
  const margin = { top: 24, right: 30, bottom: 46, left: 30 }
  const plotWidth = width - margin.left - margin.right
  const plotHeight = height - margin.top - margin.bottom
  const x = (index: number) => margin.left + (plotWidth * index) / Math.max(1, axes.length - 1)
  const y = (value: number, axis: ParallelAxis) =>
    margin.top + plotHeight - ((value - axis.min) / Math.max(1e-9, axis.max - axis.min)) * plotHeight
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Parallel coordinates plot">
        {axes.map((axis, index) => (
          <g key={axis.key}>
            <line x1={x(index)} x2={x(index)} y1={margin.top} y2={margin.top + plotHeight} stroke="var(--chart-grid)" />
            <text x={x(index)} y={margin.top - 8} textAnchor="middle" fontSize="9.5" fill="var(--text)" fontWeight={600}>{axis.label}</text>
            <text x={x(index)} y={margin.top + plotHeight + 14} textAnchor="middle" fontSize="8.5" fill="var(--chart-tick)">{axis.format(axis.max)}</text>
            <text x={x(index)} y={margin.top + plotHeight + 26} textAnchor="middle" fontSize="8.5" fill="var(--chart-tick)">{axis.format(axis.min)}</text>
          </g>
        ))}
        {sampled.map((row, rowIndex) => (
          <polyline
            key={rowIndex}
            points={row.values.map((value, index) => `${x(index)},${y(value, axes[index])}`).join(' ')}
            fill="none"
            stroke={colorFor ? colorFor(row) : row.color}
            strokeOpacity={0.16}
            strokeWidth={1.1}
          />
        ))}
      </svg>
      <div className="mt-1 text-[10px] text-[var(--text-muted)]">
        Showing {sampled.length.toLocaleString()} of {rows.length.toLocaleString()} closed issues. Each line is one issue; color indicates complexity tier.
      </div>
    </div>
  )
}
