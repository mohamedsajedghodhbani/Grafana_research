export const PALETTE = {
  indigo: '#4f46e5',
  indigoLight: '#818cf8',
  violet: '#7c3aed',
  teal: '#0d9488',
  tealLight: '#2dd4bf',
  sky: '#0284c7',
  skyLight: '#38bdf8',
  amber: '#d97706',
  amberLight: '#fbbf24',
  rose: '#e11d48',
  roseLight: '#fb7185',
  emerald: '#059669',
  slate: '#64748b',
  slateLight: '#94a3b8',
  orange: '#ea580c',
  pink: '#db2777',
  lime: '#65a30d',
  cyan: '#0891b2',
}

export const CATEGORICAL = [
  PALETTE.indigo,
  PALETTE.teal,
  PALETTE.amber,
  PALETTE.sky,
  PALETTE.rose,
  PALETTE.violet,
  PALETTE.emerald,
  PALETTE.orange,
  PALETTE.pink,
  PALETTE.lime,
  PALETTE.cyan,
  PALETTE.slate,
]

export const STATE_COLORS: Record<string, string> = {
  open: PALETTE.amber,
  closed: PALETTE.indigo,
  OPEN: PALETTE.amber,
  CLOSED: PALETTE.indigo,
}

export const TIER_COLORS: Record<string, string> = {
  low: PALETTE.teal,
  medium: PALETTE.amber,
  high: PALETTE.rose,
}

export const TYPE_COLORS: Record<string, string> = {
  bug: PALETTE.rose,
  'feature-request': PALETTE.indigo,
  docs: PALETTE.sky,
  question: PALETTE.teal,
  epic: PALETTE.violet,
  chore: PALETTE.slate,
  ux: PALETTE.pink,
  accessibility: PALETTE.cyan,
  'build-packaging': PALETTE.orange,
  regression: PALETTE.roseLight,
  Untyped: PALETTE.slateLight,
}

export function colorFor(index: number): string {
  return CATEGORICAL[index % CATEGORICAL.length]
}

export function tierColor(tier: string): string {
  return TIER_COLORS[tier] ?? PALETTE.slate
}

export function typeColor(type: string, index = 0): string {
  return TYPE_COLORS[type] ?? colorFor(index)
}

export function heatColor(value: number, max: number): string {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0
  const from = [239, 246, 255]
  const to = [67, 56, 202]
  const rgb = from.map((channel, index) => Math.round(channel + (to[index] - channel) * ratio))
  return `rgb(${rgb.join(',')})`
}

export function divergingColor(value: number): string {
  const clamped = Math.max(-1, Math.min(1, value))
  if (clamped >= 0) {
    const alpha = 0.08 + clamped * 0.82
    return `rgba(79, 70, 229, ${alpha.toFixed(3)})`
  }
  const alpha = 0.08 + Math.abs(clamped) * 0.82
  return `rgba(225, 29, 72, ${alpha.toFixed(3)})`
}
