import type { Metadata } from 'next'
import type { PublicProjectData } from '@/lib/public/project'
import { parseCompensationAmount } from '@/lib/projects/search'
import { getSafeDisplayText } from '@/lib/render-guards'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type JsonLd = Record<string, any>

/**
 * Build Next.js Metadata for a project public page.
 */
export function buildProjectMetadata(
  project: PublicProjectData,
  baseUrl: string
): Metadata {
  const title = `${getSafeProjectTitle(project)} | 建設円陣`
  const description = buildDescription(project)
  const url = `${baseUrl}/projects/${project.id}`

  const openGraph: Metadata['openGraph'] = {
    title,
    description,
    type: 'article',
    url,
    siteName: '建設円陣',
  }

  return {
    title,
    description,
    openGraph,
    twitter: { card: 'summary' },
    alternates: { canonical: url },
  }
}

function getSafeProjectTitle(project: PublicProjectData): string {
  return getSafeDisplayText(project.title, '案件情報') ?? '案件情報'
}

function buildDescription(project: PublicProjectData): string {
  const description = getSafeDisplayText(project.description)

  if (!description) {
    return '建設円陣の案件情報'
  }
  if (description.length > 120) {
    return description.slice(0, 120) + '…'
  }
  return description
}

/**
 * Build JobPosting JSON-LD for a project public page.
 */
export function buildProjectJsonLd(
  project: PublicProjectData,
  baseUrl: string
): JsonLd {
  const title = getSafeProjectTitle(project)
  const description =
    getSafeDisplayText(project.description, '建設円陣の案件情報') ?? '建設円陣の案件情報'

  const jsonLd: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title,
    description,
    datePosted: project.created_at,
    employmentType: 'CONTRACTOR',
    url: `${baseUrl}/projects/${project.id}`,
  }

  // validThrough
  if (project.end_date && project.end_date !== '1970-01-01') {
    jsonLd.validThrough = project.end_date
  }

  // jobLocation
  const safeLocation = getSafeDisplayText(project.location)
  if (safeLocation) {
    jsonLd.jobLocation = {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressRegion: safeLocation,
      },
    }
  }

  // baseSalary
  const amount = parseCompensationAmount(project.compensation)
  if (amount !== null) {
    jsonLd.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: 'JPY',
      value: {
        '@type': 'QuantitativeValue',
        value: amount,
        unitText: 'DAY',
      },
    }
  }

  // hiringOrganization
  if (project.company) {
    const hiringOrganization: JsonLd = {
      '@type': 'Organization',
      name: getSafeDisplayText(project.company.name, '企業情報') ?? '企業情報',
    }
    const safeCompanyAddress = getSafeDisplayText(project.company.address)
    if (safeCompanyAddress) {
      hiringOrganization.address = safeCompanyAddress
    }
    jsonLd.hiringOrganization = hiringOrganization
  }

  return jsonLd
}
