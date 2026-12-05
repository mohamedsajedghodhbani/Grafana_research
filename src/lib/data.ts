import { gunzipSync } from 'fflate'
import type {
  FieldMeta,
  Issue,
  IssuesPayload,
  MetaPayload,
  QualityPayload,
  SubIssuesPayload,
  ValidationPayload,
} from '../types'

const decoder = new TextDecoder('utf-8')

async function loadCompressed<T>(name: string): Promise<T> {
  const gz = await fetch(`/data/${name}.json.gz`)
  if (gz.ok) {
    const bytes = new Uint8Array(await gz.arrayBuffer())
    // Some static servers transparently decode .gz payloads (Content-Encoding: gzip).
    // In that case the buffer is already plain JSON, so only inflate when the magic bytes are present.
    const isGzip = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b
    const text = decoder.decode(isGzip ? gunzipSync(bytes) : bytes)
    return JSON.parse(text) as T
  }
  const plain = await fetch(`/data/${name}.json`)
  if (!plain.ok) throw new Error(`Unable to load /data/${name}.json`)
  return (await plain.json()) as T
}

function rowToIssue(fields: FieldMeta[], row: unknown[]): Issue {
  const issue = {} as Record<string, unknown>
  fields.forEach((field, index) => {
    issue[field.key] = row[index]
  })
  // Reconstruct URL when the compact payload omits it.
  if (!issue.url) issue.url = `https://github.com/grafana/grafana/issues/${issue.number}`
  if (issue.parent_number == null && issue.parent_issue_url) {
    const match = String(issue.parent_issue_url).match(/\/issues\/(\d+)/)
    if (match) issue.parent_number = Number(match[1])
  }
  return issue as unknown as Issue
}

export interface AppData {
  issues: Issue[]
  fields: FieldMeta[]
  meta: MetaPayload
  quality: QualityPayload
  validation: ValidationPayload
  subissues: SubIssuesPayload
  snapshot: string
  generatedAt: string
  byNumber: Map<number, Issue>
}

export async function loadAppData(): Promise<AppData> {
  const [issuesPayload, meta, quality, validation, subissues] = await Promise.all([
    loadCompressed<IssuesPayload>('issues'),
    loadCompressed<MetaPayload>('meta'),
    loadCompressed<QualityPayload>('quality'),
    loadCompressed<ValidationPayload>('validation'),
    loadCompressed<SubIssuesPayload>('subissues'),
  ])

  const issues = issuesPayload.rows.map((row) => rowToIssue(issuesPayload.fields, row))
  const byNumber = new Map<number, Issue>()
  for (const issue of issues) byNumber.set(issue.number, issue)

  return {
    issues,
    fields: issuesPayload.fields,
    meta,
    quality,
    validation,
    subissues,
    snapshot: issuesPayload.snapshot,
    generatedAt: issuesPayload.generatedAt,
    byNumber,
  }
}
