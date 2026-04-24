import { escapeXml, wrapCdata } from './xml-utils'

// --- Types ---

export interface StanbyJobData {
  referenceNumber: string
  title: string
  description: string
  state: string
  city: string
  station: string | null
  salary: string
  jobType: string
  benefits: string
  insurance: string
  preventSmoke: string
  workingHours: string
  holiday: string
  contractPeriod: string
  education: string | null
  trialPeriod: string | null
  businessContents: string | null
  jobInformation: string | null
  imageUrls: string[]
  expiresAt: string | null
  companyName: string
  companyAddress: string
}

// --- Utility functions ---

const JOB_TYPE_MAP: Record<string, string> = {
  full_time: '正社員',
  contract: '契約社員',
  dispatch: '派遣社員',
  part_time: 'パート・アルバイト',
  freelance: '業務委託',
}

/** Truncate title to maxLength using String.length (UTF-16 code units) */
export function truncateTitle(title: string, maxLength: number): string {
  if (title.length <= maxLength) return title
  return title.slice(0, maxLength)
}

/** Map DB job_type to Japanese. Returns original value with console.warn for unknown types. */
export function mapStanbyJobType(jobType: string): string {
  const mapped = JOB_TYPE_MAP[jobType]
  if (mapped) return mapped
  console.warn(`[stanby-feed] Unknown job_type: ${jobType}`)
  return jobType
}

/** Validate salary format: 給与区分+金額+円 */
export function validateSalaryFormat(salary: string): boolean {
  return /^(年収|月給|時給|日給).+円$/.test(salary)
}

// --- Feed generation ---

function buildJobXml(job: StanbyJobData, baseUrl: string): string {
  const lines: string[] = []
  lines.push('  <job>')

  // Required 15 elements
  lines.push(`    <url>${escapeXml(`${baseUrl}/jobs/${job.referenceNumber}`)}</url>`)
  lines.push(`    <referencenumber>${escapeXml(job.referenceNumber)}</referencenumber>`)
  lines.push(`    <title>${escapeXml(truncateTitle(job.title, 35))}</title>`)
  lines.push(`    <company>${escapeXml(job.companyName)}</company>`)
  lines.push(`    <state>${escapeXml(job.state)}</state>`)
  lines.push(`    <city>${escapeXml(job.city)}</city>`)
  lines.push(`    <description>${wrapCdata(job.description)}</description>`)

  if (!validateSalaryFormat(job.salary)) {
    console.warn(`[stanby-feed] Invalid salary format: ${job.salary} (ref: ${job.referenceNumber})`)
  }
  lines.push(`    <salary>${escapeXml(job.salary)}</salary>`)

  lines.push(`    <jobtype>${escapeXml(mapStanbyJobType(job.jobType))}</jobtype>`)
  lines.push(`    <benefits>${escapeXml(job.benefits)}</benefits>`)
  lines.push(`    <insurance>${escapeXml(job.insurance)}</insurance>`)
  lines.push(`    <preventsmoke>${escapeXml(job.preventSmoke)}</preventsmoke>`)
  lines.push(`    <timeshift>${escapeXml(job.workingHours)}</timeshift>`)
  lines.push(`    <holiday>${escapeXml(job.holiday)}</holiday>`)
  lines.push(`    <contractperiod>${escapeXml(job.contractPeriod)}</contractperiod>`)

  // Recommended (output only when value exists)
  if (job.education) {
    lines.push(`    <education>${escapeXml(job.education)}</education>`)
  }
  if (job.station) {
    lines.push(`    <station>${escapeXml(job.station)}</station>`)
  }
  if (job.imageUrls.length > 0) {
    lines.push(`    <imageurls>${job.imageUrls.map((u) => escapeXml(u)).join(',')}</imageurls>`)
  }
  if (job.companyAddress) {
    lines.push(`    <companyaddress>${escapeXml(job.companyAddress)}</companyaddress>`)
  }

  // Optional (output only when value exists)
  if (job.trialPeriod) {
    lines.push(`    <trialperiod>${escapeXml(job.trialPeriod)}</trialperiod>`)
  }
  if (job.businessContents) {
    lines.push(`    <businesscontents>${escapeXml(job.businessContents)}</businesscontents>`)
  }
  if (job.jobInformation) {
    lines.push(`    <jobinformation>${escapeXml(job.jobInformation)}</jobinformation>`)
  }
  if (job.expiresAt) {
    lines.push(`    <expdate>${job.expiresAt.slice(0, 10)}</expdate>`)
  }

  lines.push('  </job>')
  return lines.join('\n')
}

/** Generate stanby XML feed from job data. Pure function — no DB access. */
export function generateStanbyFeed(
  jobs: StanbyJobData[],
  baseUrl: string
): string {
  const lines: string[] = []
  lines.push('<?xml version="1.0" encoding="UTF-8"?>')
  lines.push('<jobs>')

  for (const job of jobs) {
    lines.push(buildJobXml(job, baseUrl))
  }

  lines.push('</jobs>')
  return lines.join('\n')
}
