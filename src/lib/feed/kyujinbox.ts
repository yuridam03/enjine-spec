import { createAdminClient } from '@/lib/supabase/admin'

// --- Utility functions ---

/** Escape XML special characters */
export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** Strip HTML tags from text (only matches tags starting with a letter or /) */
export function stripHtml(text: string): string {
  return text.replace(/<\/?[a-zA-Z][^>]*>/g, '')
}

/** Remove XML-invalid control characters (keep \t, \n, \r) */
export function stripControlChars(text: string): string {
  return text.replace(
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,
    ''
  )
}

/** Sanitize text for XML output: strip HTML, control chars, then escape */
function sanitize(text: string): string {
  return escapeXml(stripControlChars(stripHtml(text)))
}

const JOB_TYPE_MAP: Record<string, string> = {
  full_time: '正社員',
  contract: '契約社員',
  dispatch: '派遣社員',
  part_time: 'パート・アルバイト',
  freelance: '業務委託',
}

/** Map DB job_type to Japanese label. Returns undefined for unknown values. */
export function mapJobType(jobType: string | null): string | undefined {
  if (!jobType) return undefined
  return JOB_TYPE_MAP[jobType]
}

// --- DB row type ---

interface JobPostingRow {
  id: string
  reference_number: string
  title: string
  description: string
  state: string
  city: string
  station: string | null
  salary: string
  job_type: string
  benefits: string
  insurance: string
  working_hours: string
  requirements: string | null
  image_urls: string[]
  published_at: string | null
  created_at: string
  companies: {
    id: string
    name: string
    status: string
  } | null
}

// --- Feed generation ---

function formatJstNow(): string {
  const now = new Date()
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000)
  const y = jst.getUTCFullYear()
  const mo = String(jst.getUTCMonth() + 1).padStart(2, '0')
  const d = String(jst.getUTCDate()).padStart(2, '0')
  const h = String(jst.getUTCHours()).padStart(2, '0')
  const mi = String(jst.getUTCMinutes()).padStart(2, '0')
  const s = String(jst.getUTCSeconds()).padStart(2, '0')
  return `${y}-${mo}-${d}T${h}:${mi}:${s}+09:00`
}

function formatPostDate(publishedAt: string | null, createdAt: string): string {
  const dateStr = publishedAt ?? createdAt
  return dateStr.slice(0, 10)
}

function buildJobXml(row: JobPostingRow): string {
  const company = row.companies
  if (!company) return ''

  const lines: string[] = []
  lines.push('  <job>')
  lines.push(`    <url>https://enjine.app/jobs/${escapeXml(row.id)}</url>`)
  lines.push(`    <title>${sanitize(row.title)}</title>`)
  lines.push(`    <company>${sanitize(company.name)}</company>`)
  lines.push(`    <description>${sanitize(row.description)}</description>`)
  lines.push(`    <postDate>${formatPostDate(row.published_at, row.created_at)}</postDate>`)
  lines.push(`    <referenceNumber>${escapeXml(row.reference_number)}</referenceNumber>`)

  const jobTypeLabel = mapJobType(row.job_type)
  if (jobTypeLabel) {
    lines.push(`    <jobType>${escapeXml(jobTypeLabel)}</jobType>`)
  }

  lines.push(`    <salary>${sanitize(row.salary)}</salary>`)
  lines.push(`    <state>${sanitize(row.state)}</state>`)
  lines.push(`    <city>${sanitize(row.city)}</city>`)

  if (row.station) {
    lines.push(`    <station>${sanitize(row.station)}</station>`)
  }

  if (row.requirements) {
    lines.push(`    <experience>${sanitize(row.requirements)}</experience>`)
  }

  lines.push(`    <workingHours>${sanitize(row.working_hours)}</workingHours>`)

  if (row.image_urls && row.image_urls.length > 0) {
    lines.push('    <imageUrls>')
    for (const url of row.image_urls) {
      lines.push(`      <imageUrl>${escapeXml(stripControlChars(url))}</imageUrl>`)
    }
    lines.push('    </imageUrls>')
  }

  lines.push(`    <benefits>${sanitize(row.benefits)}</benefits>`)
  lines.push(`    <insurance>${sanitize(row.insurance)}</insurance>`)
  lines.push('  </job>')

  return lines.join('\n')
}

/** Generate kyujinbox XML feed from published job postings */
export async function generateKyujinBoxFeed(): Promise<string> {
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('job_postings')
    .select(
      'id, reference_number, title, description, state, city, station, salary, job_type, benefits, insurance, working_hours, requirements, image_urls, published_at, created_at, companies!inner(id, name, status)'
    )
    .eq('status', 'published')
    .eq('companies.status', 'active')

  if (error) {
    throw new Error(`Failed to fetch job postings: ${error.message}`)
  }

  const rows = (data ?? []) as unknown as JobPostingRow[]
  const jobEntries = rows
    .filter((row) => row.companies !== null)
    .map((row) => buildJobXml(row))
    .filter((xml) => xml !== '')

  const lines: string[] = []
  lines.push('<?xml version="1.0" encoding="UTF-8"?>')
  lines.push('<jobs>')
  lines.push('  <publisher>エンジン</publisher>')
  lines.push('  <publisherUrl>https://enjine.app</publisherUrl>')
  lines.push(`  <lastBuildDate>${formatJstNow()}</lastBuildDate>`)

  for (const entry of jobEntries) {
    lines.push(entry)
  }

  lines.push('</jobs>')

  return lines.join('\n')
}
