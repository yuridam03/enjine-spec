import type { Metadata } from 'next'
import type { PublicCompanyData, PublicMemberData, PublicReviewData } from '@/lib/public/company'
import { getSafeDisplayText } from '@/lib/render-guards'

/**
 * Returns NEXT_PUBLIC_BASE_URL or throws if not set.
 */
export function getBaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_BASE_URL
  if (!url) {
    throw new Error('NEXT_PUBLIC_BASE_URL is not set')
  }
  return url
}

/**
 * Build Next.js Metadata for a company public page.
 */
export function buildCompanyMetadata(
  company: PublicCompanyData,
  baseUrl: string
): Metadata {
  const companyName = getSafeDisplayText(company.name, '企業情報') ?? '企業情報'
  const description = buildDescription(company)
  const title = `${companyName} | 建設円陣`
  const url = `${baseUrl}/companies/${company.id}`

  const openGraph: Metadata['openGraph'] = {
    title,
    description,
    type: 'website',
    url,
    siteName: '建設円陣',
    ...(company.logo_url ? { images: [{ url: company.logo_url }] } : {}),
  }

  return {
    title,
    description,
    openGraph,
    alternates: { canonical: url },
  }
}

function buildDescription(company: PublicCompanyData): string {
  const companyName = getSafeDisplayText(company.name, '企業情報') ?? '企業情報'
  const companyAddress =
    getSafeDisplayText(company.address, '所在地は確認中です') ?? '所在地は確認中です'
  const specialties = getSafeDisplayText(company.specialties)
  const strengths = getSafeDisplayText(company.strengths)
  const base = `${companyName}（${companyAddress}）の企業情報。`

  if (specialties && strengths) {
    const truncated = strengths.length > 80 ? strengths.slice(0, 80) + '…' : strengths
    return `${base}得意分野：${specialties}。${truncated}`
  }
  if (specialties) {
    return `${base}得意分野：${specialties}。`
  }
  if (strengths) {
    const truncated = strengths.length > 80 ? strengths.slice(0, 80) + '…' : strengths
    return `${base}${truncated}`
  }
  return `${base}建設円陣で詳細を確認できます。`
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type JsonLd = Record<string, any>

/**
 * Build Organization JSON-LD for a company public page.
 */
export function buildCompanyJsonLd(
  company: PublicCompanyData,
  _members: PublicMemberData[],
  reviews: PublicReviewData[],
  reviewCount: number,
  baseUrl: string
): JsonLd {
  const safeCompanyName = getSafeDisplayText(company.name, '企業情報') ?? '企業情報'
  const safeCompanyAddress = getSafeDisplayText(company.address)
  const safeStrengths = getSafeDisplayText(company.strengths)
  const safeSpecialties = getSafeDisplayText(company.specialties)

  const jsonLd: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: safeCompanyName,
    url: `${baseUrl}/companies/${company.id}`,
  }

  if (safeCompanyAddress) {
    jsonLd.address = {
      '@type': 'PostalAddress',
      addressLocality: safeCompanyAddress,
    }
  }

  if (safeStrengths) {
    jsonLd.description = safeStrengths
  }

  if (safeSpecialties) {
    jsonLd.knowsAbout = [safeSpecialties]
  }

  if (reviewCount > 0) {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: company.average_rating,
      reviewCount,
      bestRating: 5,
      worstRating: 1,
    }

    jsonLd.review = reviews.map((r) => {
      const entry: JsonLd = {
        '@type': 'Review',
        author: {
          '@type': 'Organization',
          name: getSafeDisplayText(r.reviewer?.name, '不明') ?? '不明',
        },
        reviewRating: {
          '@type': 'Rating',
          ratingValue: r.rating,
          bestRating: 5,
          worstRating: 1,
        },
      }
      const safeComment = getSafeDisplayText(r.comment)
      if (safeComment) {
        entry.reviewBody = safeComment
      }
      return entry
    })
  }

  return jsonLd
}
