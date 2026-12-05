export type Numeric = number | null | undefined

export function finite(values: Numeric[]): number[] {
  return values.filter((value): value is number => value != null && Number.isFinite(value))
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

export function mean(values: number[]): number | null {
  return values.length ? sum(values) / values.length : null
}

export function quantile(values: number[], q: number): number | null {
  if (!values.length) return null
  if (values.length === 1) return values[0]
  const sorted = [...values].sort((a, b) => a - b)
  const position = (sorted.length - 1) * Math.max(0, Math.min(1, q))
  const base = Math.floor(position)
  const rest = position - base
  return sorted[base] + (sorted[Math.min(base + 1, sorted.length - 1)] - sorted[base]) * rest
}

export function median(values: number[]): number | null {
  return quantile(values, 0.5)
}

export function variance(values: number[]): number | null {
  if (values.length < 2) return null
  const avg = mean(values)!
  return sum(values.map((value) => (value - avg) ** 2)) / (values.length - 1)
}

export function stdDev(values: number[]): number | null {
  const v = variance(values)
  return v == null ? null : Math.sqrt(v)
}

export interface SummaryStats {
  n: number
  mean: number | null
  median: number | null
  p25: number | null
  p75: number | null
  p90: number | null
  p95: number | null
  min: number | null
  max: number | null
  sd: number | null
  sum: number
}

export function summarize(values: number[]): SummaryStats {
  return {
    n: values.length,
    mean: mean(values),
    median: median(values),
    p25: quantile(values, 0.25),
    p75: quantile(values, 0.75),
    p90: quantile(values, 0.9),
    p95: quantile(values, 0.95),
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
    sd: stdDev(values),
    sum: sum(values),
  }
}

export function rank(values: number[]): number[] {
  const indexed = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value)
  const ranks = new Array<number>(values.length)
  let i = 0
  while (i < indexed.length) {
    let j = i
    while (j + 1 < indexed.length && indexed[j + 1].value === indexed[i].value) j += 1
    const averageRank = (i + 1 + j + 1) / 2
    for (let k = i; k <= j; k += 1) ranks[indexed[k].index] = averageRank
    i = j + 1
  }
  return ranks
}

export function pearson(x: number[], y: number[]): { r: number; n: number; p: number } | null {
  const n = Math.min(x.length, y.length)
  if (n < 3) return null
  const meanX = mean(x)!
  const meanY = mean(y)!
  let numerator = 0
  let sumX = 0
  let sumY = 0
  for (let i = 0; i < n; i += 1) {
    const dx = x[i] - meanX
    const dy = y[i] - meanY
    numerator += dx * dy
    sumX += dx * dx
    sumY += dy * dy
  }
  const denominator = Math.sqrt(sumX * sumY)
  if (denominator === 0) return null
  const r = numerator / denominator
  const t = r * Math.sqrt((n - 2) / Math.max(1e-12, 1 - r * r))
  return { r, n, p: twoSidedTPValue(t, n - 2) }
}

export function spearman(x: number[], y: number[]): { rho: number; n: number; p: number } | null {
  const n = Math.min(x.length, y.length)
  if (n < 3) return null
  const result = pearson(rank(x.slice(0, n)), rank(y.slice(0, n)))
  return result ? { rho: result.r, n, p: result.p } : null
}

export type CorrelationMethod = 'pearson' | 'spearman'

export interface CorrelationCell {
  x: string
  y: string
  value: number | null
  n: number
  p: number | null
}

export interface CorrelationMatrix {
  labels: string[]
  cells: CorrelationCell[]
  method: CorrelationMethod
}

export function correlationMatrix(
  rows: Record<string, number | null | undefined>[],
  columns: Array<{ key: string; label: string }>,
  method: CorrelationMethod,
): CorrelationMatrix {
  const cells: CorrelationCell[] = []
  for (const x of columns) {
    for (const y of columns) {
      const pairs = rows
        .map((row) => [row[x.key], row[y.key]] as const)
        .filter((pair): pair is readonly [number, number] => pair[0] != null && pair[1] != null && Number.isFinite(pair[0]) && Number.isFinite(pair[1]))
      const xs = pairs.map((pair) => pair[0])
      const ys = pairs.map((pair) => pair[1])
      const result = method === 'pearson' ? pearson(xs, ys) : spearman(xs, ys)
      cells.push({
        x: x.key,
        y: y.key,
        value: result ? ('r' in result ? result.r : result.rho) : null,
        n: result?.n ?? pairs.length,
        p: result?.p ?? null,
      })
    }
  }
  return { labels: columns.map((column) => column.label), cells, method }
}

// ---------------------------------------------------------------------------
// Distributions
// ---------------------------------------------------------------------------
const EPS = 1e-12

function erf(x: number): number {
  // Abramowitz & Stegun 7.1.26
  const sign = x < 0 ? -1 : 1
  const ax = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * ax)
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax)
  return sign * y
}

export function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2))
}

function gammaLn(x: number): number {
  const cof = [
    76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
    0.1208650973866179e-2, -0.5395239384953e-5,
  ]
  let y = x
  let tmp = x + 5.5
  tmp -= (x + 0.5) * Math.log(tmp)
  let ser = 1.000000000190015
  for (let j = 0; j < 6; j += 1) {
    y += 1
    ser += cof[j] / y
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x)
}

function lowerRegGamma(s: number, x: number): number {
  if (x <= 0) return 0
  if (x < s + 1) {
    let ap = s
    let sumValue = 1 / s
    let del = sumValue
    for (let n = 0; n < 200; n += 1) {
      ap += 1
      del *= x / ap
      sumValue += del
      if (Math.abs(del) < Math.abs(sumValue) * EPS) break
    }
    return sumValue * Math.exp(-x + s * Math.log(x) - gammaLn(s))
  }
  return 1 - upperRegGamma(s, x)
}

function upperRegGamma(s: number, x: number): number {
  if (x <= 0) return 1
  if (x < s + 1) return 1 - lowerRegGamma(s, x)
  let b = x + 1 - s
  let c = 1 / EPS
  let d = 1 / b
  let h = d
  for (let i = 1; i <= 200; i += 1) {
    const an = -i * (i - s)
    b += 2
    d = an * d + b
    if (Math.abs(d) < EPS) d = EPS
    c = b + an / c
    if (Math.abs(c) < EPS) c = EPS
    d = 1 / d
    const delta = d * c
    h *= delta
    if (Math.abs(delta - 1) < EPS) break
  }
  return Math.exp(-x + s * Math.log(x) - gammaLn(s)) * h
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const qab = a + b
  const qap = a + 1
  const qam = a - 1
  let c = 1
  let d = 1 - (qab * x) / qap
  if (Math.abs(d) < EPS) d = EPS
  d = 1 / d
  let h = d
  for (let m = 1; m <= 200; m += 1) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    if (Math.abs(d) < EPS) d = EPS
    c = 1 + aa / c
    if (Math.abs(c) < EPS) c = EPS
    d = 1 / d
    h *= d * c
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    if (Math.abs(d) < EPS) d = EPS
    c = 1 + aa / c
    if (Math.abs(c) < EPS) c = EPS
    d = 1 / d
    const delta = d * c
    h *= delta
    if (Math.abs(delta - 1) < EPS) break
  }
  return h
}

export function regIncBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const bt = Math.exp(gammaLn(a + b) - gammaLn(a) - gammaLn(b) + a * Math.log(x) + b * Math.log(1 - x))
  if (x < (a + 1) / (a + b + 2)) return (bt * betaContinuedFraction(a, b, x)) / a
  return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b
}

export function twoSidedTPValue(t: number, df: number): number {
  if (!Number.isFinite(t) || df <= 0) return 1
  return regIncBeta(df / 2, 0.5, df / (df + t * t))
}

export function chiSquarePValue(x: number, df: number): number {
  if (df <= 0) return 1
  return upperRegGamma(df / 2, x / 2)
}

// ---------------------------------------------------------------------------
// Group tests
// ---------------------------------------------------------------------------
export interface KruskalResult {
  h: number
  df: number
  p: number
  n: number
  groups: number
}

export function kruskalWallis(groups: number[][]): KruskalResult | null {
  const filtered = groups.filter((group) => group.length > 0)
  if (filtered.length < 2) return null
  const combined = filtered.flat()
  if (combined.length < 4) return null
  const ranks = rank(combined)
  let offset = 0
  const rankSums: number[] = []
  for (const group of filtered) {
    rankSums.push(sum(ranks.slice(offset, offset + group.length)))
    offset += group.length
  }
  const N = combined.length
  const hRaw =
    (12 / (N * (N + 1))) * sum(rankSums.map((rankSum, index) => (rankSum * rankSum) / filtered[index].length)) -
    3 * (N + 1)
  const counts = new Map<number, number>()
  combined.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1))
  const tieCorrection =
    1 - sum([...counts.values()].map((count) => count ** 3 - count)) / (N ** 3 - N)
  const h = tieCorrection > 0 ? hRaw / tieCorrection : hRaw
  const df = filtered.length - 1
  return { h, df, p: chiSquarePValue(h, df), n: N, groups: filtered.length }
}

export interface MannWhitneyResult {
  u: number
  z: number
  p: number
  n1: number
  n2: number
}

export function mannWhitney(a: number[], b: number[]): MannWhitneyResult | null {
  if (a.length < 2 || b.length < 2) return null
  const combined = [...a, ...b]
  const ranks = rank(combined)
  const rankSumA = sum(ranks.slice(0, a.length))
  const u = rankSumA - (a.length * (a.length + 1)) / 2
  const n1 = a.length
  const n2 = b.length
  const N = n1 + n2
  const counts = new Map<number, number>()
  combined.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1))
  const tie = sum([...counts.values()].map((count) => count ** 3 - count))
  const variance = ((n1 * n2) / 12) * (N + 1 - tie / (N * (N - 1)))
  const z = variance > 0 ? (u - (n1 * n2) / 2) / Math.sqrt(variance) : 0
  const p = 2 * (1 - normalCdf(Math.abs(z)))
  return { u, z, p, n1, n2 }
}

// ---------------------------------------------------------------------------
// Regression
// ---------------------------------------------------------------------------
export interface RegressionCoefficient {
  name: string
  estimate: number
  stdError: number | null
  t: number | null
  p: number | null
}

export interface RegressionResult {
  n: number
  k: number
  r2: number
  adjR2: number
  coefficients: RegressionCoefficient[]
  rmse: number
}

function invertMatrix(matrix: number[][]): number[][] | null {
  const n = matrix.length
  const augmented = matrix.map((row, index) => [
    ...row,
    ...Array.from({ length: n }, (_, column) => (column === index ? 1 : 0)),
  ])
  for (let column = 0; column < n; column += 1) {
    let pivot = column
    for (let row = column + 1; row < n; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row
    }
    if (Math.abs(augmented[pivot][column]) < 1e-12) return null
    ;[augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]]
    const divisor = augmented[column][column]
    for (let j = 0; j < 2 * n; j += 1) augmented[column][j] /= divisor
    for (let row = 0; row < n; row += 1) {
      if (row === column) continue
      const factor = augmented[row][column]
      if (factor === 0) continue
      for (let j = 0; j < 2 * n; j += 1) augmented[row][j] -= factor * augmented[column][j]
    }
  }
  return augmented.map((row) => row.slice(n))
}

export function multipleRegression(
  y: number[],
  predictors: Array<{ name: string; values: number[] }>,
): RegressionResult | null {
  const n = y.length
  if (n < predictors.length + 3) return null
  if (predictors.some((predictor) => predictor.values.length !== n)) return null
  const columns = [
    { name: 'Intercept', values: Array.from({ length: n }, () => 1) },
    ...predictors,
  ]
  const k = columns.length
  const xtx = Array.from({ length: k }, () => Array.from({ length: k }, () => 0))
  const xty = Array.from({ length: k }, () => 0)
  for (let i = 0; i < n; i += 1) {
    for (let a = 0; a < k; a += 1) {
      xty[a] += columns[a].values[i] * y[i]
      for (let b = 0; b < k; b += 1) {
        xtx[a][b] += columns[a].values[i] * columns[b].values[i]
      }
    }
  }
  const inverse = invertMatrix(xtx)
  if (!inverse) return null
  const beta = inverse.map((row) => sum(row.map((value, index) => value * xty[index])))
  const meanY = mean(y)!
  let sse = 0
  let sst = 0
  for (let i = 0; i < n; i += 1) {
    const predicted = sum(columns.map((column, index) => beta[index] * column.values[i]))
    sse += (y[i] - predicted) ** 2
    sst += (y[i] - meanY) ** 2
  }
  const df = n - k
  const mse = df > 0 ? sse / df : null
  const r2 = sst > 0 ? 1 - sse / sst : 0
  const adjR2 = df > 0 ? 1 - (1 - r2) * ((n - 1) / df) : r2
  const coefficients: RegressionCoefficient[] = beta.map((estimate, index) => {
    const variance = mse != null ? mse * inverse[index][index] : null
    const stdError = variance != null ? Math.sqrt(Math.max(0, variance)) : null
    const t = stdError && stdError > 0 ? estimate / stdError : null
    return {
      name: columns[index].name,
      estimate,
      stdError,
      t,
      p: t != null && df > 0 ? twoSidedTPValue(t, df) : null,
    }
  })
  return { n, k, r2, adjR2, coefficients, rmse: mse != null ? Math.sqrt(mse) : 0 }
}

// ---------------------------------------------------------------------------
// Distribution helpers
// ---------------------------------------------------------------------------
export interface BoxStats {
  n: number
  min: number
  q1: number
  median: number
  q3: number
  max: number
  whiskerLow: number
  whiskerHigh: number
  outliers: number
  mean: number
}

export function boxStats(values: number[]): BoxStats | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const q1 = quantile(sorted, 0.25)!
  const med = quantile(sorted, 0.5)!
  const q3 = quantile(sorted, 0.75)!
  const iqr = q3 - q1
  const lowFence = q1 - 1.5 * iqr
  const highFence = q3 + 1.5 * iqr
  const inside = sorted.filter((value) => value >= lowFence && value <= highFence)
  return {
    n: values.length,
    min: sorted[0],
    q1,
    median: med,
    q3,
    max: sorted[sorted.length - 1],
    whiskerLow: inside.length ? inside[0] : q1,
    whiskerHigh: inside.length ? inside[inside.length - 1] : q3,
    outliers: sorted.length - inside.length,
    mean: mean(sorted)!,
  }
}

export interface HistogramBin {
  start: number
  end: number
  label: string
  count: number
}

export function histogram(values: number[], bins = 20, min?: number, max?: number): HistogramBin[] {
  if (!values.length) return []
  const lo = min ?? Math.min(...values)
  const hi = max ?? Math.max(...values)
  if (lo === hi) {
    return [{ start: lo, end: hi, label: `${lo.toFixed(1)}`, count: values.length }]
  }
  const width = (hi - lo) / bins
  const result = Array.from({ length: bins }, (_, index) => ({
    start: lo + index * width,
    end: lo + (index + 1) * width,
    label: `${formatBin(lo + index * width)}–${formatBin(lo + (index + 1) * width)}`,
    count: 0,
  }))
  for (const value of values) {
    const index = Math.min(bins - 1, Math.max(0, Math.floor((value - lo) / width)))
    result[index].count += 1
  }
  return result
}

function formatBin(value: number): string {
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}k`
  if (Math.abs(value) >= 10) return value.toFixed(0)
  return value.toFixed(1)
}

export interface OutlierResult {
  lowerFence: number
  upperFence: number
  outliers: number[]
  count: number
}

export function iqrOutliers(values: number[]): OutlierResult {
  if (!values.length) return { lowerFence: 0, upperFence: 0, outliers: [], count: 0 }
  const q1 = quantile(values, 0.25)!
  const q3 = quantile(values, 0.75)!
  const iqr = q3 - q1
  const lowerFence = q1 - 1.5 * iqr
  const upperFence = q3 + 1.5 * iqr
  const outliers = values.filter((value) => value < lowerFence || value > upperFence)
  return { lowerFence, upperFence, outliers, count: outliers.length }
}

export function movingAverage(values: number[], window = 3): Array<number | null> {
  return values.map((_, index) => {
    if (index < window - 1) return null
    const slice = values.slice(index - window + 1, index + 1)
    return mean(slice)
  })
}

export function sampleDeterministic<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items
  const step = items.length / max
  return Array.from({ length: max }, (_, index) => items[Math.floor(index * step)])
}

export function pareto(values: number[]): Array<{ value: number; cumulative: number }> {
  const total = sum(values)
  let running = 0
  return values.map((value) => {
    running += value
    return { value, cumulative: total > 0 ? (running / total) * 100 : 0 }
  })
}

export function safeDiv(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null
}
