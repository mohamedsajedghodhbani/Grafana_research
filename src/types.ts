export type IssueState = 'open' | 'closed'

export interface Issue {
  id: number
  number: number
  url: string
  title: string
  state: IssueState
  state_reason: string | null
  author: string
  author_association: string
  assignees: string | null
  milestone: string | null
  created_at: string
  updated_at: string
  closed_at: string | null
  days_to_close: number | null
  locked: boolean
  comments: number
  reactions_total: number
  labels: string | null
  n_labels: number
  type: string | null
  primary_type: string
  areas: string | null
  datasources: string | null
  priority: string | null
  primary_priority: string
  other_labels: string | null
  keyword_domains: string | null
  domains_all: string | null
  n_domains: number
  is_cross_domain: boolean
  primary_domain: string
  title_len: number
  body_len: number
  body_words: number
  code_blocks: number
  n_images: number
  n_urls: number
  has_stack_trace: boolean
  n_versions_mentioned: number
  n_issue_refs: number
  referenced_issues: string | null
  has_sub_issues: boolean
  sub_issues_total: number
  sub_issues_completed: number
  sub_issues_pct_completed: number
  is_sub_issue: boolean
  parent_issue_url: string | null
  parent_number: number | null
  checklist_total: number
  checklist_done: number
  is_split: boolean
  complexity_score: number
  complexity_tier: string
  created_year: number
  created_month: string
  created_quarter: string
  closed_year: number | null
  closed_month: string | null
  age_days: number | null
}

export interface FieldMeta {
  key: keyof Issue
  label: string
  type: 'int' | 'float' | 'string' | 'bool' | 'datetime'
  group: string
  description: string
}

export interface IssuesPayload {
  generatedAt: string
  snapshot: string
  count: number
  fields: FieldMeta[]
  rows: unknown[][]
}

export interface SubIssueChild {
  number: number
  title: string
  state: string
  repo: string
  url: string
  existsInData: boolean
  stateSource: 'data' | 'links'
  stateMismatch: boolean
  source: 'data' | 'links'
}

export interface ParentIssue {
  number: number
  title: string
  state: string
  url: string
  createdAt: string | null
  closedAt: string | null
  type: string
  complexity: number | null
  tier: string | null
  author: string | null
  subIssuesTotal: number
  subIssuesCompleted: number
  completionPct: number
  inData: boolean
  children: SubIssueChild[]
  childRows: number
  closedChildRows: number
  openChildRows: number
}

export interface SubIssuesPayload {
  generatedAt: string
  parents: ParentIssue[]
  summary: {
    parents: number
    parentsInData: number
    linkRows: number
    uniqueLinks: number
    duplicateLinkRows: number
    childrenInData: number
    aggregateChildren: number
    aggregateCompleted: number
    linksMissingFromData: number
    stateMismatches: number
    parentsMissingFromLinks: number
  }
}

export interface ValidationItem {
  label: string
  summary: string | number | null
  computed: string | number | null
  delta: number | null
  status: 'pass' | 'fail' | 'unavailable'
}

export interface ValidationGroup {
  name: string
  passed: number
  total: number
  items: ValidationItem[]
}

export interface ValidationPayload {
  generatedAt: string
  totalItems: number
  passedItems: number
  groups: ValidationGroup[]
}

export interface MissingnessItem {
  key: string
  label: string
  group: string
  type: string
  missing: number
  missingPct: number
  unique: number
}

export interface QualityPayload {
  generatedAt: string
  snapshot: string
  rows: number
  columns: number
  sourceRows: number
  sourceColumns: number
  duplicates: {
    fullRows: number
    id: number
    number: number
    url: number
    titleRows: number
    titleGroups: number
  }
  emptyColumns: string[]
  missingness: MissingnessItem[]
  dateIntegrity: {
    minCreated: string
    maxCreated: string
    minClosed: string
    maxClosed: string
    closedWithoutClosedAt: number
    openWithClosedAt: number
    closedBeforeCreated: number
    updatedBeforeCreated: number
    closedAfterUpdated: number
    negativeResolution: number
    resolutionFormulaMismatches: number
    maxResolutionDays: number
    minResolutionDays: number
  }
  outliers: {
    bodyLenOver100k: number
    versionMentionsOver100: number
    urlsOver50: number
    maxBodyLen: number
    maxVersionMentions: number
    maxUrls: number
  }
  migrationEvent: {
    date: string
    issues: number
    authors: number
    topAuthor: string | null
    topAuthorIssues: number
    migratedDiscussionLabels: number
    featureRequests: number
  }
  subIssueLinks: SubIssuesPayload['summary']
  notes: string[]
}

export interface MetaPayload {
  generatedAt: string
  snapshot: string
  snapshotTimestamp: string
  counts: {
    issues: number
    open: number
    closed: number
    authors: number
    parents: number
    subIssues: number
    domains: number
  }
  sources: Array<{ file: string; sha256: string; sheets: string[] }>
  methods: Record<string, string>
  limitations: string[]
}

export interface Filters {
  from: string
  to: string
  states: string[]
  types: string[]
  priorities: string[]
  associations: string[]
  domains: string[]
  tiers: string[]
  crossDomain: 'all' | 'cross' | 'single'
  authorQuery: string
}

export type FilterKey = keyof Filters

export interface Insight {
  id: string
  category: string
  title: string
  finding: string
  evidence: string[]
  scope: string
  interpretation: string
  recommendation: string
  limitation?: string
  confidence: 'high' | 'medium' | 'low'
  tone: 'positive' | 'warning' | 'neutral' | 'critical'
  metric?: string
  value?: string
}
