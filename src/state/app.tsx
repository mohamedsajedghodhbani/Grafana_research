import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { AppData } from '../lib/data'
import type { Filters, Issue } from '../types'

const DEFAULT_FILTERS: Filters = {
  from: '',
  to: '',
  states: [],
  types: [],
  priorities: [],
  associations: [],
  domains: [],
  tiers: [],
  crossDomain: 'all',
  authorQuery: '',
}

interface AppContextValue {
  data: AppData
  filters: Filters
  setFilter: <K extends keyof Filters>(key: K, value: Filters[K]) => void
  toggleFilter: (key: 'states' | 'types' | 'priorities' | 'associations' | 'domains' | 'tiers', value: string) => void
  resetFilters: () => void
  filtered: Issue[]
  activeFilterCount: number
  options: {
    states: string[]
    types: string[]
    priorities: string[]
    associations: string[]
    domains: string[]
    tiers: string[]
  }
  dateBounds: { min: string; max: string }
}

const AppContext = createContext<AppContextValue | null>(null)

function readFiltersFromUrl(): Filters {
  if (typeof window === 'undefined') return DEFAULT_FILTERS
  const params = new URLSearchParams(window.location.search)
  const list = (key: string) => (params.get(key) ? params.get(key)!.split('~').filter(Boolean) : [])
  return {
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    states: list('state'),
    types: list('type'),
    priorities: list('priority'),
    associations: list('assoc'),
    domains: list('domain'),
    tiers: list('tier'),
    crossDomain: (params.get('cross') as Filters['crossDomain']) || 'all',
    authorQuery: params.get('author') ?? '',
  }
}

function writeFiltersToUrl(filters: Filters) {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams()
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  if (filters.states.length) params.set('state', filters.states.join('~'))
  if (filters.types.length) params.set('type', filters.types.join('~'))
  if (filters.priorities.length) params.set('priority', filters.priorities.join('~'))
  if (filters.associations.length) params.set('assoc', filters.associations.join('~'))
  if (filters.domains.length) params.set('domain', filters.domains.join('~'))
  if (filters.tiers.length) params.set('tier', filters.tiers.join('~'))
  if (filters.crossDomain !== 'all') params.set('cross', filters.crossDomain)
  if (filters.authorQuery) params.set('author', filters.authorQuery)
  const query = params.toString()
  const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
  window.history.replaceState(null, '', next)
}

export function matchesFilters(issue: Issue, filters: Filters): boolean {
  const day = issue.created_at.slice(0, 10)
  if (filters.from && day < filters.from) return false
  if (filters.to && day > filters.to) return false
  if (filters.states.length && !filters.states.includes(issue.state)) return false
  if (filters.types.length && !filters.types.includes(issue.primary_type)) return false
  if (filters.priorities.length && !filters.priorities.includes(issue.primary_priority)) return false
  if (filters.associations.length && !filters.associations.includes(issue.author_association)) return false
  if (filters.tiers.length && !filters.tiers.includes(issue.complexity_tier)) return false
  if (filters.crossDomain === 'cross' && !issue.is_cross_domain) return false
  if (filters.crossDomain === 'single' && issue.is_cross_domain) return false
  if (filters.authorQuery && !issue.author.toLowerCase().includes(filters.authorQuery.toLowerCase())) return false
  if (filters.domains.length) {
    const domains = issue.keyword_domains ? issue.keyword_domains.split('|') : ['Unclassified']
    if (!domains.some((domain) => filters.domains.includes(domain))) return false
  }
  return true
}

export function AppProvider({ data, children }: { data: AppData; children: ReactNode }) {
  const [filters, setFilters] = useState<Filters>(() => readFiltersFromUrl())

  useEffect(() => {
    writeFiltersToUrl(filters)
  }, [filters])

  const setFilter = useCallback(<K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }))
  }, [])

  const toggleFilter = useCallback(
    (key: 'states' | 'types' | 'priorities' | 'associations' | 'domains' | 'tiers', value: string) => {
      setFilters((current) => {
        const existing = current[key]
        return {
          ...current,
          [key]: existing.includes(value) ? existing.filter((item) => item !== value) : [...existing, value],
        }
      })
    },
    [],
  )

  const resetFilters = useCallback(() => setFilters(DEFAULT_FILTERS), [])

  const filtered = useMemo(
    () => data.issues.filter((issue) => matchesFilters(issue, filters)),
    [data.issues, filters],
  )

  const options = useMemo(() => {
    const counts = (values: string[]) => {
      const map = new Map<string, number>()
      values.forEach((value) => map.set(value, (map.get(value) ?? 0) + 1))
      return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([value]) => value)
    }
    const domainSet = new Set<string>()
    for (const issue of data.issues) {
      if (issue.keyword_domains) {
        issue.keyword_domains.split('|').forEach((domain) => domainSet.add(domain))
      } else {
        domainSet.add('Unclassified')
      }
    }
    return {
      states: ['open', 'closed'],
      types: counts(data.issues.map((issue) => issue.primary_type)),
      priorities: counts(data.issues.map((issue) => issue.primary_priority)),
      associations: counts(data.issues.map((issue) => issue.author_association)),
      domains: [...domainSet].sort(),
      tiers: ['low', 'medium', 'high'],
    }
  }, [data.issues])

  const dateBounds = useMemo(() => {
    let min = ''
    let max = ''
    for (const issue of data.issues) {
      const day = issue.created_at.slice(0, 10)
      if (!min || day < min) min = day
      if (!max || day > max) max = day
    }
    return { min, max }
  }, [data.issues])

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (filters.from) count += 1
    if (filters.to) count += 1
    count += filters.states.length
    count += filters.types.length
    count += filters.priorities.length
    count += filters.associations.length
    count += filters.domains.length
    count += filters.tiers.length
    if (filters.crossDomain !== 'all') count += 1
    if (filters.authorQuery) count += 1
    return count
  }, [filters])

  const value = useMemo(
    () => ({
      data,
      filters,
      setFilter,
      toggleFilter,
      resetFilters,
      filtered,
      activeFilterCount,
      options,
      dateBounds,
    }),
    [data, filters, setFilter, toggleFilter, resetFilters, filtered, activeFilterCount, options, dateBounds],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
