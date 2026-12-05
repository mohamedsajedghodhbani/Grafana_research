import { describe, expect, it } from 'vitest'
import {
  correlationMatrix,
  histogram,
  iqrOutliers,
  kruskalWallis,
  mannWhitney,
  median,
  multipleRegression,
  pearson,
  spearman,
  summarize,
} from '../src/lib/stats'

describe('descriptive statistics', () => {
  it('computes a null-safe median', () => {
    expect(median([])).toBeNull()
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
  })

  it('summarizes known values without distorting percentiles', () => {
    const result = summarize([1, 2, 3, 4, 5])
    expect(result.n).toBe(5)
    expect(result.mean).toBe(3)
    expect(result.median).toBe(3)
    expect(result.min).toBe(1)
    expect(result.max).toBe(5)
  })

  it('bins values into a fixed number of intervals', () => {
    const bins = histogram([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 5)
    expect(bins).toHaveLength(5)
    expect(bins.reduce((total, bin) => total + bin.count, 0)).toBe(10)
  })
})

describe('correlation', () => {
  it('detects a perfect monotonic relationship with Spearman', () => {
    const result = spearman([1, 2, 3, 4, 5], [10, 20, 30, 40, 50])
    expect(result?.rho).toBeCloseTo(1, 10)
    expect(result?.n).toBe(5)
  })

  it('detects a perfect linear relationship with Pearson', () => {
    const result = pearson([1, 2, 3, 4], [3, 5, 7, 9])
    expect(result?.r).toBeCloseTo(1, 10)
  })

  it('produces a symmetric matrix with unit diagonal', () => {
    const rows = [
      { a: 1, b: 2 },
      { a: 2, b: 4 },
      { a: 3, b: 6 },
      { a: 4, b: 8 },
    ]
    const matrix = correlationMatrix(rows, [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], 'pearson')
    const ab = matrix.cells.find((cell) => cell.x === 'a' && cell.y === 'b')
    const ba = matrix.cells.find((cell) => cell.x === 'b' && cell.y === 'a')
    const aa = matrix.cells.find((cell) => cell.x === 'a' && cell.y === 'a')
    expect(ab?.value).toBeCloseTo(1, 10)
    expect(ba?.value).toBeCloseTo(ab?.value ?? NaN, 10)
    expect(aa?.value).toBeCloseTo(1, 10)
  })
})

describe('outliers and hypothesis tests', () => {
  it('flags extreme values using the 1.5 IQR fence', () => {
    const result = iqrOutliers([...Array.from({ length: 20 }, (_, index) => index + 1), 500])
    expect(result.count).toBeGreaterThanOrEqual(1)
    expect(result.upperFence).toBeLessThan(500)
  })

  it('finds a separation between groups with Kruskal-Wallis', () => {
    const result = kruskalWallis([
      [1, 2, 3, 4, 5, 6],
      [21, 22, 23, 24, 25, 26],
      [41, 42, 43, 44, 45, 46],
    ])
    expect(result).not.toBeNull()
    expect(result!.p).toBeLessThan(0.01)
  })

  it('finds a separation between two groups with Mann-Whitney', () => {
    const result = mannWhitney([1, 2, 3, 4, 5, 6, 7, 8], [50, 51, 52, 53, 54, 55, 56, 57])
    expect(result).not.toBeNull()
    expect(result!.p).toBeLessThan(0.01)
  })
})

describe('multiple regression', () => {
  it('recovers known coefficients from a noiseless linear model', () => {
    const y: number[] = []
    const x1: number[] = []
    const x2: number[] = []
    for (let i = 1; i <= 40; i += 1) {
      const a = (i % 7) - 3
      const b = Math.floor(i / 5)
      x1.push(a)
      x2.push(b)
      y.push(2 + 3 * a - 1.5 * b)
    }
    const result = multipleRegression(y, [
      { name: 'x1', values: x1 },
      { name: 'x2', values: x2 },
    ])
    expect(result).not.toBeNull()
    expect(result!.r2).toBeCloseTo(1, 8)
    expect(result!.coefficients[0].estimate).toBeCloseTo(2, 6)
    expect(result!.coefficients[1].estimate).toBeCloseTo(3, 6)
    expect(result!.coefficients[2].estimate).toBeCloseTo(-1.5, 6)
  })

  it('refuses to fit when the sample is too small', () => {
    expect(multipleRegression([1, 2], [{ name: 'x', values: [1, 2] }])).toBeNull()
  })
})
