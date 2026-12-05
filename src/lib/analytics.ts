import type { Issue } from '../types'
import {
  boxStats,
  finite,
  histogram,
  mean,
  median,
  quantile,
  safeDiv,
  sampleDeterministic,
  summarize,
  type BoxStats,
  type SummaryStats,
} from './stats'

export const ENTITY_LABEL: Record<string, string> = {
  Untyped: 'Untyped',
  Unclassified: 'Unclassified',
  'No priority': 'No priority',
  none: 'None',
}

export interface Kpis {
  total: number
  open: number
  closed: number
  closureRate: number | null
  contributors: number
  medianResolution: number | null
  meanResolution: number | null
  p90Resolution: number | null
  medianOpenAge: number | null
  avgComments: number | null
  avgReactions: number | null
  medianComments: number | null
  avgComplexity: number | null
  medianComplexity: number | null
  crossDomainPct: number | null
  subIssueParentsPct: number | null
  parents: number
  subIssues: number
  subIssueCompletion: number | null
  checklistIssues: number
  checklistCompletion: number | null
  untypedPct: number | null
  priorityCoverage: number | null
  issueWithLabelsPct: number | null
}

export function computeKpis(rows: Issue[]): Kpis {
  const total = rows.length
  const open = rows.filter((row) => row.state === 'open').length
  const closed = rows.filter((row) => row.state === 'closed').length
  const resolutions = finite(rows.map((row) => row.days_to_close))
  const openAges = finite(rows.filter((row) => row.state === 'open').map((row) => row.age_days))
  const comments = finite(rows.map((row) => row.comments))
  const reactions = finite(rows.map((row) => row.reactions_total))
  const complexity = finite(rows.map((row) => row.complexity_score))
  const parents = rows.filter((row) => row.has_sub_issues)
  const parentTotal = parents.reduce((totalValue, row) => totalValue + row.sub_issues_total, 0)
  const parentDone = parents.reduce((totalValue, row) => totalValue + row.sub_issues_completed, 0)
  const checklists = rows.filter((row) => row.checklist_total > 0)
  const checklistTotal = checklists.reduce((totalValue, row) => totalValue + row.checklist_total, 0)
  const checklistDone = checklists.reduce((totalValue, row) => totalValue + row.checklist_done, 0)
  return {
    total,
    open,
    closed,
    closureRate: safeDiv(closed, total),
    contributors: new Set(rows.map((row) => row.author)).size,
    medianResolution: median(resolutions),
    meanResolution: mean(resolutions),
    p90Resolution: quantile(resolutions, 0.9),
    medianOpenAge: median(openAges),
    avgComments: mean(comments),
    avgReactions: mean(reactions),
    medianComments: median(comments),
    avgComplexity: mean(complexity),
    medianComplexity: median(complexity),
    crossDomainPct: safeDiv(rows.filter((row) => row.is_cross_domain).length, total),
    subIssueParentsPct: safeDiv(parents.length, total),
    parents: parents.length,
    subIssues: rows.filter((row) => row.is_sub_issue).length,
    subIssueCompletion: safeDiv(parentDone, parentTotal),
    checklistIssues: checklists.length,
    checklistCompletion: safeDiv(checklistDone, checklistTotal),
    untypedPct: safeDiv(rows.filter((row) => row.primary_type === 'Untyped').length, total),
    priorityCoverage: safeDiv(rows.filter((row) => row.primary_priority !== 'No priority').length, total),
    issueWithLabelsPct: safeDiv(rows.filter((row) => row.n_labels > 0).length, total),
  }
}

export interface GroupStat {
  key: string
  label: string
  n: number
  open: number
  closed: number
  closureRate: number | null
  medianResolution: number | null
  meanResolution: number | null
  p25Resolution: number | null
  p75Resolution: number | null
  avgComplexity: number | null
  avgComments: number | null
  avgReactions: number | null
  avgLabels: number | null
  share: number | null
}

export function groupStats(
  rows: Issue[],
  keyFn: (row: Issue) => string,
  labelFn: (key: string) => string = (key) => key,
): GroupStat[] {
  const groups = new Map<string, Issue[]>()
  for (const row of rows) {
    const key = keyFn(row)
    const list = groups.get(key)
    if (list) list.push(row)
    else groups.set(key, [row])
  }
  const total = rows.length
  return [...groups.entries()]
    .map(([key, group]) => {
      const closed = group.filter((row) => row.state === 'closed')
      const resolutions = finite(closed.map((row) => row.days_to_close))
      return {
        key,
        label: labelFn(key),
        n: group.length,
        open: group.length - closed.length,
        closed: closed.length,
        closureRate: safeDiv(closed.length, group.length),
        medianResolution: median(resolutions),
        meanResolution: mean(resolutions),
        p25Resolution: quantile(resolutions, 0.25),
        p75Resolution: quantile(resolutions, 0.75),
        avgComplexity: mean(finite(group.map((row) => row.complexity_score))),
        avgComments: mean(finite(group.map((row) => row.comments))),
        avgReactions: mean(finite(group.map((row) => row.reactions_total))),
        avgLabels: mean(finite(group.map((row) => row.n_labels))),
        share: safeDiv(group.length, total),
      }
    })
    .sort((a, b) => b.n - a.n)
}

export function typeStats(rows: Issue[]): GroupStat[] {
  return groupStats(rows, (row) => row.primary_type)
}

export function priorityStats(rows: Issue[]): GroupStat[] {
  return groupStats(rows, (row) => row.primary_priority)
}

export function associationStats(rows: Issue[]): GroupStat[] {
  return groupStats(rows, (row) => row.author_association)
}

export function tierStats(rows: Issue[]): GroupStat[] {
  const order = ['low', 'medium', 'high']
  return groupStats(rows, (row) => row.complexity_tier).sort(
    (a, b) => order.indexOf(a.key) - order.indexOf(b.key),
  )
}

export function splitTokens(value: string | null): string[] {
  if (!value) return []
  return value.split('|').map((token) => token.trim()).filter(Boolean)
}

export function domainStats(rows: Issue[]): GroupStat[] {
  const groups = new Map<string, Issue[]>()
  for (const row of rows) {
    const domains = splitTokens(row.keyword_domains)
    const list = domains.length ? domains : ['Unclassified']
    for (const domain of list) {
      const group = groups.get(domain)
      if (group) group.push(row)
      else groups.set(domain, [row])
    }
  }
  const total = rows.length
  return [...groups.entries()]
    .map(([key, group]) => {
      const closed = group.filter((row) => row.state === 'closed')
      const resolutions = finite(closed.map((row) => row.days_to_close))
      return {
        key,
        label: key,
        n: group.length,
        open: group.length - closed.length,
        closed: closed.length,
        closureRate: safeDiv(closed.length, group.length),
        medianResolution: median(resolutions),
        meanResolution: mean(resolutions),
        p25Resolution: quantile(resolutions, 0.25),
        p75Resolution: quantile(resolutions, 0.75),
        avgComplexity: mean(finite(group.map((row) => row.complexity_score))),
        avgComments: mean(finite(group.map((row) => row.comments))),
        avgReactions: mean(finite(group.map((row) => row.reactions_total))),
        avgLabels: mean(finite(group.map((row) => row.n_labels))),
        share: safeDiv(group.length, total),
      }
    })
    .sort((a, b) => b.n - a.n)
}

export interface ComboStat {
  key: string
  n: number
  open: number
  share: number | null
  medianResolution: number | null
}

export function domainCombos(rows: Issue[], limit = 15): ComboStat[] {
  const groups = new Map<string, Issue[]>()
  for (const row of rows) {
    const tokens = splitTokens(row.keyword_domains)
    const key = tokens.length ? [...tokens].sort().join(' + ') : 'Unclassified'
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return [...groups.entries()]
    .map(([key, group]) => {
      const closed = group.filter((row) => row.state === 'closed')
      return {
        key,
        n: group.length,
        open: group.length - closed.length,
        share: safeDiv(group.length, rows.length),
        medianResolution: median(finite(closed.map((row) => row.days_to_close))),
      }
    })
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
}

export function labelTokenStats(rows: Issue[], limit = 20): Array<{ key: string; n: number; share: number | null }> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    for (const token of splitTokens(row.labels)) counts.set(token, (counts.get(token) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([key, n]) => ({ key, n, share: safeDiv(n, rows.length) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
}

export function typeComboStats(rows: Issue[], limit = 12): ComboStat[] {
  const groups = new Map<string, Issue[]>()
  for (const row of rows) {
    const key = row.type ?? '(no type labels)'
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return [...groups.entries()]
    .map(([key, group]) => {
      const closed = group.filter((row) => row.state === 'closed')
      return {
        key,
        n: group.length,
        open: group.length - closed.length,
        share: safeDiv(group.length, rows.length),
        medianResolution: median(finite(closed.map((row) => row.days_to_close))),
      }
    })
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
}

export interface MonthlyPoint {
  month: string
  created: number
  closed: number
  net: number
  cumulativeCreated: number
  cumulativeClosed: number
  backlog: number
  medianResolution: number | null
  p25: number | null
  p75: number | null
}

function monthRange(start: string, end: string): string[] {
  if (!start || !end) return []
  const [startYear, startMonth] = start.split('-').map(Number)
  const [endYear, endMonth] = end.split('-').map(Number)
  const months: string[] = []
  let year = startYear
  let month = startMonth
  while (year < endYear || (year === endYear && month <= endMonth)) {
    months.push(`${year}-${String(month).padStart(2, '0')}`)
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  return months
}

export function monthlyFlow(rows: Issue[], snapshot: string): MonthlyPoint[] {
  if (!rows.length) return []
  const createdMap = new Map<string, number>()
  const closedMap = new Map<string, number>()
  const resolutionMap = new Map<string, number[]>()
  let minMonth = '9999-99'
  let maxMonth = '0000-00'
  for (const row of rows) {
    const created = row.created_month
    createdMap.set(created, (createdMap.get(created) ?? 0) + 1)
    if (created < minMonth) minMonth = created
    if (created > maxMonth) maxMonth = created
    if (row.closed_month) {
      closedMap.set(row.closed_month, (closedMap.get(row.closed_month) ?? 0) + 1)
      if (row.closed_month > maxMonth) maxMonth = row.closed_month
      if (row.days_to_close != null) {
        const list = resolutionMap.get(row.closed_month)
        if (list) list.push(row.days_to_close)
        else resolutionMap.set(row.closed_month, [row.days_to_close])
      }
    }
  }
  const endMonth = maxMonth > snapshot.slice(0, 7) ? maxMonth : snapshot.slice(0, 7)
  const months = monthRange(minMonth, endMonth)
  let cumulativeCreated = 0
  let cumulativeClosed = 0
  return months.map((month) => {
    const created = createdMap.get(month) ?? 0
    const closed = closedMap.get(month) ?? 0
    cumulativeCreated += created
    cumulativeClosed += closed
    const resolution = resolutionMap.get(month) ?? []
    return {
      month,
      created,
      closed,
      net: created - closed,
      cumulativeCreated,
      cumulativeClosed,
      backlog: cumulativeCreated - cumulativeClosed,
      medianResolution: median(resolution),
      p25: quantile(resolution, 0.25),
      p75: quantile(resolution, 0.75),
    }
  })
}

export interface CohortRow {
  year: number
  n: number
  open: number
  closed: number
  closureRate: number | null
  openShare: number | null
  medianResolution: number | null
  p25Resolution: number | null
  p75Resolution: number | null
  avgComplexity: number | null
}

export function yearCohorts(rows: Issue[]): CohortRow[] {
  const groups = new Map<number, Issue[]>()
  for (const row of rows) {
    const group = groups.get(row.created_year)
    if (group) group.push(row)
    else groups.set(row.created_year, [row])
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, group]) => {
      const closed = group.filter((row) => row.state === 'closed')
      const resolutions = finite(closed.map((row) => row.days_to_close))
      return {
        year,
        n: group.length,
        open: group.length - closed.length,
        closed: closed.length,
        closureRate: safeDiv(closed.length, group.length),
        openShare: safeDiv(group.length - closed.length, group.length),
        medianResolution: median(resolutions),
        p25Resolution: quantile(resolutions, 0.25),
        p75Resolution: quantile(resolutions, 0.75),
        avgComplexity: mean(finite(group.map((row) => row.complexity_score))),
      }
    })
}

export interface AuthorStat {
  author: string
  n: number
  open: number
  closed: number
  medianResolution: number | null
  avgComments: number | null
  avgReactions: number | null
  avgComplexity: number | null
  association: string
  share: number | null
  cumulativeShare?: number
}

export function authorStats(rows: Issue[], limit = 25): AuthorStat[] {
  const groups = new Map<string, Issue[]>()
  for (const row of rows) {
    const group = groups.get(row.author)
    if (group) group.push(row)
    else groups.set(row.author, [row])
  }
  return [...groups.entries()]
    .map(([author, group]) => {
      const closed = group.filter((row) => row.state === 'closed')
      const associations = new Map<string, number>()
      group.forEach((row) => associations.set(row.author_association, (associations.get(row.author_association) ?? 0) + 1))
      return {
        author,
        n: group.length,
        open: group.length - closed.length,
        closed: closed.length,
        medianResolution: median(finite(closed.map((row) => row.days_to_close))),
        avgComments: mean(finite(group.map((row) => row.comments))),
        avgReactions: mean(finite(group.map((row) => row.reactions_total))),
        avgComplexity: mean(finite(group.map((row) => row.complexity_score))),
        association: [...associations.entries()].sort((a, b) => b[1] - a[1])[0][0],
        share: safeDiv(group.length, rows.length),
      }
    })
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
}

export function authorPareto(rows: Issue[]): { authors: number; top1: number; top5: number; top10: number; gini: number; curve: Array<{ share: number; cumulative: number }> } {
  const counts = new Map<string, number>()
  for (const row of rows) counts.set(row.author, (counts.get(row.author) ?? 0) + 1)
  const sorted = [...counts.values()].sort((a, b) => b - a)
  const total = rows.length
  const top = (pct: number) => {
    const count = Math.max(1, Math.ceil(sorted.length * pct))
    return safeDiv(sorted.slice(0, count).reduce((sum, value) => sum + value, 0), total) ?? 0
  }
  const curve: Array<{ share: number; cumulative: number }> = []
  let running = 0
  sorted.forEach((value, index) => {
    running += value
    if (index < 200) curve.push({ share: (index + 1) / sorted.length, cumulative: running / total })
  })
  // Gini over author issue counts.
  const sortedAsc = [...sorted].sort((a, b) => a - b)
  const n = sortedAsc.length
  const gini =
    n > 0
      ? (2 * sortedAsc.reduce((acc, value, index) => acc + (index + 1) * value, 0)) / (n * sortedAsc.reduce((a, b) => a + b, 0)) -
        (n + 1) / n
      : 0
  return { authors: sorted.length, top1: top(0.01), top5: top(0.05), top10: top(0.1), gini, curve }
}

export function monthlyUniqueAuthors(rows: Issue[]): Array<{ month: string; authors: number }> {
  const groups = new Map<string, Set<string>>()
  for (const row of rows) {
    const set = groups.get(row.created_month)
    if (set) set.add(row.author)
    else groups.set(row.created_month, new Set([row.author]))
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, authors]) => ({ month, authors: authors.size }))
}

export interface DailyAnomaly {
  date: string
  count: number
  mean: number
  sd: number
  z: number
}

export function dailyAnomalies(rows: Issue[]): DailyAnomaly[] {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const date = row.created_at.slice(0, 10)
    counts.set(date, (counts.get(date) ?? 0) + 1)
  }
  const entries = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  const values = entries.map(([, count]) => count)
  const avg = mean(values) ?? 0
  const sd = values.length > 1 ? Math.sqrt(sumSquares(values, avg) / (values.length - 1)) : 0
  return entries
    .map(([date, count]) => ({ date, count, mean: avg, sd, z: sd > 0 ? (count - avg) / sd : 0 }))
    .filter((item) => item.z >= 4)
    .sort((a, b) => b.z - a.z)
    .slice(0, 12)
}

function sumSquares(values: number[], avg: number): number {
  return values.reduce((sum, value) => sum + (value - avg) ** 2, 0)
}

export function monthHeatmap(rows: Issue[]): Array<{ year: number; month: number; count: number }> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const key = `${row.created_year}-${Number(row.created_at.slice(5, 7))}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts.entries()].map(([key, count]) => {
    const [year, month] = key.split('-').map(Number)
    return { year, month, count }
  })
}

export function dayOfWeekStats(rows: Issue[]): Array<{ day: string; created: number; medianResolution: number | null }> {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const groups = new Map<number, Issue[]>()
  for (const row of rows) {
    const day = new Date(row.created_at).getUTCDay()
    const group = groups.get(day)
    if (group) group.push(row)
    else groups.set(day, [row])
  }
  return names.map((day, index) => {
    const group = groups.get(index) ?? []
    return {
      day,
      created: group.length,
      medianResolution: median(finite(group.filter((row) => row.state === 'closed').map((row) => row.days_to_close))),
    }
  })
}

export function monthOfYearStats(rows: Issue[]): Array<{ month: string; created: number; medianResolution: number | null }> {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const groups = new Map<number, Issue[]>()
  for (const row of rows) {
    const month = Number(row.created_at.slice(5, 7)) - 1
    const group = groups.get(month)
    if (group) group.push(row)
    else groups.set(month, [row])
  }
  return names.map((month, index) => {
    const group = groups.get(index) ?? []
    return {
      month,
      created: group.length,
      medianResolution: median(finite(group.filter((row) => row.state === 'closed').map((row) => row.days_to_close))),
    }
  })
}

export function resolutionDistribution(rows: Issue[], bins = 24): ReturnType<typeof histogram> {
  const values = finite(rows.filter((row) => row.state === 'closed').map((row) => row.days_to_close))
  return histogram(values, bins)
}

export function logResolutionDistribution(rows: Issue[], bins = 24) {
  const values = finite(rows.filter((row) => row.state === 'closed').map((row) => row.days_to_close)).map((value) =>
    Math.log10(value + 1),
  )
  const result = histogram(values, bins)
  return result.map((bin) => ({
    ...bin,
    label: `${formatLogDay(bin.start)}–${formatLogDay(bin.end)}`,
  }))
}

function formatLogDay(logValue: number): string {
  const value = 10 ** logValue - 1
  if (value < 1) return '<1d'
  if (value < 30) return `${value.toFixed(0)}d`
  if (value < 365) return `${(value / 30.44).toFixed(0)}mo`
  return `${(value / 365.25).toFixed(1)}y`
}

export interface TextStat {
  key: string
  label: string
  summary: SummaryStats
}

export function textStats(rows: Issue[]): TextStat[] {
  const definitions: Array<[keyof Issue, string]> = [
    ['title_len', 'Title characters'],
    ['body_len', 'Body characters'],
    ['body_words', 'Body words'],
    ['code_blocks', 'Code blocks'],
    ['n_images', 'Images'],
    ['n_urls', 'URLs'],
    ['n_versions_mentioned', 'Version mentions'],
    ['n_issue_refs', 'Issue references'],
    ['comments', 'Comments'],
    ['reactions_total', 'Reactions'],
  ]
  return definitions.map(([key, label]) => ({
    key,
    label,
    summary: summarize(finite(rows.map((row) => Number(row[key])))),
  }))
}

export function complexityBox(rows: Issue[]): Array<{ key: string; label: string; box: BoxStats | null }> {
  return ['low', 'medium', 'high'].map((tier) => {
    const group = rows.filter((row) => row.complexity_tier === tier && row.state === 'closed')
    return {
      key: tier,
      label: tier,
      box: boxStats(finite(group.map((row) => row.days_to_close))),
    }
  })
}

export function resolutionBoxByType(rows: Issue[], minN = 30): Array<{ key: string; label: string; box: BoxStats | null; n: number }> {
  const groups = new Map<string, Issue[]>()
  for (const row of rows) {
    if (row.state !== 'closed') continue
    const group = groups.get(row.primary_type)
    if (group) group.push(row)
    else groups.set(row.primary_type, [row])
  }
  return [...groups.entries()]
    .filter(([, group]) => group.length >= minN)
    .map(([key, group]) => ({
      key,
      label: key,
      box: boxStats(finite(group.map((row) => row.days_to_close))),
      n: group.length,
    }))
    .sort((a, b) => (b.box?.median ?? 0) - (a.box?.median ?? 0))
}

export function binnedComplexityResolution(rows: Issue[]): Array<{ complexity: string; resolution: string; count: number }> {
  const closed = rows.filter((row) => row.state === 'closed' && row.days_to_close != null)
  const complexityBins = [0, 10, 20, 30, 40, 50, 65]
  const resolutionBins = [0, 1, 7, 30, 90, 365, 10000]
  const resolutionLabels = ['<1d', '1–7d', '7–30d', '30–90d', '90–365d', '365d+']
  const counts = new Map<string, number>()
  for (const row of closed) {
    const cx = row.complexity_score
    const days = row.days_to_close!
    let ci = complexityBins.length - 2
    for (let i = 0; i < complexityBins.length - 1; i += 1) {
      if (cx >= complexityBins[i] && cx < complexityBins[i + 1]) {
        ci = i
        break
      }
    }
    let ri = resolutionBins.length - 2
    for (let i = 0; i < resolutionBins.length - 1; i += 1) {
      if (days >= resolutionBins[i] && days < resolutionBins[i + 1]) {
        ri = i
        break
      }
    }
    const key = `${ci}-${ri}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const result: Array<{ complexity: string; resolution: string; count: number }> = []
  for (let ci = 0; ci < complexityBins.length - 1; ci += 1) {
    for (let ri = 0; ri < resolutionBins.length - 1; ri += 1) {
      result.push({
        complexity: `${complexityBins[ci]}–${complexityBins[ci + 1]}`,
        resolution: resolutionLabels[ri],
        count: counts.get(`${ci}-${ri}`) ?? 0,
      })
    }
  }
  return result
}

export function scatterSample(rows: Issue[], max = 2500): Issue[] {
  return sampleDeterministic(
    rows.filter((row) => row.state === 'closed' && row.days_to_close != null),
    max,
  )
}

export function openIssueAges(rows: Issue[]): number[] {
  return finite(rows.filter((row) => row.state === 'open').map((row) => row.age_days))
}

export function checklistStats(rows: Issue[]): {
  issues: number
  totalItems: number
  doneItems: number
  completionRate: number | null
  fullyComplete: number
  zeroComplete: number
  medianItems: number | null
} {
  const checklists = rows.filter((row) => row.checklist_total > 0)
  const totalItems = checklists.reduce((sum, row) => sum + row.checklist_total, 0)
  const doneItems = checklists.reduce((sum, row) => sum + row.checklist_done, 0)
  return {
    issues: checklists.length,
    totalItems,
    doneItems,
    completionRate: safeDiv(doneItems, totalItems),
    fullyComplete: checklists.filter((row) => row.checklist_done === row.checklist_total).length,
    zeroComplete: checklists.filter((row) => row.checklist_done === 0).length,
    medianItems: median(checklists.map((row) => row.checklist_total)),
  }
}
