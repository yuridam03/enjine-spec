// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest'
import {
  getBaseUrl,
  buildCompanyMetadata,
  buildCompanyJsonLd,
} from '@/lib/seo/company'
import type { PublicCompanyData, PublicMemberData, PublicReviewData } from '@/lib/public/company'

const BASE_URL = 'https://enjine.example.com'
const SUSPICIOUS_HEX = 'deadbeef'.repeat(8)

const fullCompany: PublicCompanyData = {
  id: 'cmp_7Ks9mRtXvL2nQpW4jH6bYa',
  name: 'テスト建設株式会社',
  address: '東京都渋谷区',
  strengths: '丁寧な施工と迅速な対応が自慢です。お客様満足度No.1を目指しています。',
  specialties: '木造住宅, リフォーム',
  logo_url: 'https://example.com/logo.png',
  photo_urls: [],
  average_rating: 4.5,
  identity_verification_status: 'verified',
  anti_social_check_status: 'cleared',
  referral_badge: 'gold',
}

const minimalCompany: PublicCompanyData = {
  id: 'cmp_7Ks9mRtXvL2nQpW4jH6bYa',
  name: 'ミニマル建設',
  address: '大阪府大阪市',
  strengths: null,
  specialties: null,
  logo_url: null,
  photo_urls: [],
  average_rating: 0,
  identity_verification_status: 'none',
  anti_social_check_status: 'none',
  referral_badge: null,
}

const mockMembers: PublicMemberData[] = [
  { id: 'usr_aaaa0000000000000001', job_category: '電気工事士', qualifications: ['第一種電気工事士'] },
  { id: 'usr_aaaa0000000000000002', job_category: '電気工事士', qualifications: ['第二種電気工事士'] },
  { id: 'usr_aaaa0000000000000003', job_category: '管工事施工管理技士', qualifications: [] },
]

const mockReviews: PublicReviewData[] = [
  {
    id: 'rev_aaaa0000000000000001',
    rating: 5,
    comment: '素晴らしい対応でした',
    created_at: '2026-03-14T00:00:00Z',
    reviewer: { name: 'レビュー企業A', logo_url: null },
    project: { title: '住宅建設プロジェクト' },
  },
  {
    id: 'rev_aaaa0000000000000002',
    rating: 4,
    comment: null,
    created_at: '2026-03-13T00:00:00Z',
    reviewer: { name: 'レビュー企業B', logo_url: 'https://example.com/reviewer-logo.png' },
    project: { title: 'リフォーム案件' },
  },
]

// ==============================
// getBaseUrl
// ==============================
describe('getBaseUrl', () => {
  const originalEnv = process.env.NEXT_PUBLIC_BASE_URL

  afterEach(() => {
    if (originalEnv !== undefined) {
      process.env.NEXT_PUBLIC_BASE_URL = originalEnv
    } else {
      delete process.env.NEXT_PUBLIC_BASE_URL
    }
  })

  it('returns the base URL from environment', () => {
    process.env.NEXT_PUBLIC_BASE_URL = 'https://example.com'
    expect(getBaseUrl()).toBe('https://example.com')
  })

  it('throws when NEXT_PUBLIC_BASE_URL is not set', () => {
    delete process.env.NEXT_PUBLIC_BASE_URL
    expect(() => getBaseUrl()).toThrow('NEXT_PUBLIC_BASE_URL')
  })
})

// ==============================
// buildCompanyMetadata
// ==============================
describe('buildCompanyMetadata', () => {
  it('generates full metadata with specialties and strengths', () => {
    const meta = buildCompanyMetadata(fullCompany, BASE_URL)
    expect(meta.title).toBe('テスト建設株式会社 | 建設円陣')
    expect(meta.description).toContain('テスト建設株式会社')
    expect(meta.description).toContain('東京都渋谷区')
    expect(meta.description).toContain('木造住宅, リフォーム')
    expect(meta.description).toContain('丁寧な施工')
    expect(meta.openGraph?.title).toBe('テスト建設株式会社 | 建設円陣')
    expect(meta.openGraph?.url).toBe(`${BASE_URL}/companies/${fullCompany.id}`)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((meta.openGraph as any)?.type).toBe('website')
    expect(meta.openGraph?.siteName).toBe('建設円陣')
    expect(meta.openGraph?.images).toEqual([{ url: 'https://example.com/logo.png' }])
  })

  it('generates fallback description when specialties is null', () => {
    const company = { ...fullCompany, specialties: null }
    const meta = buildCompanyMetadata(company, BASE_URL)
    expect(meta.description).toContain('テスト建設株式会社')
    expect(meta.description).toContain('東京都渋谷区')
    expect(meta.description).not.toContain('null')
  })

  it('generates fallback description when both specialties and strengths are null', () => {
    const meta = buildCompanyMetadata(minimalCompany, BASE_URL)
    expect(meta.description).toContain('ミニマル建設')
    expect(meta.description).toContain('大阪府大阪市')
    expect(meta.description).toContain('建設円陣で詳細を確認できます')
  })

  it('omits og:image when logo_url is null', () => {
    const meta = buildCompanyMetadata(minimalCompany, BASE_URL)
    expect(meta.openGraph?.images).toBeUndefined()
  })

  it('truncates strengths to 80 chars in description', () => {
    const longStrengths = 'あ'.repeat(100)
    const company = { ...fullCompany, strengths: longStrengths }
    const meta = buildCompanyMetadata(company, BASE_URL)
    // Description should contain truncated strengths
    const descStr = meta.description as string
    expect(descStr.length).toBeLessThan(200)
  })
})

// ==============================
// buildCompanyJsonLd
// ==============================
describe('buildCompanyJsonLd', () => {
  it('generates full JSON-LD with reviews', () => {
    const jsonLd = buildCompanyJsonLd(fullCompany, mockMembers, mockReviews, 2, BASE_URL)
    expect(jsonLd['@context']).toBe('https://schema.org')
    expect(jsonLd['@type']).toBe('Organization')
    expect(jsonLd.name).toBe('テスト建設株式会社')
    expect(jsonLd.url).toBe(`${BASE_URL}/companies/${fullCompany.id}`)
    expect(jsonLd.address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: '東京都渋谷区',
    })
    expect(jsonLd.description).toBe(fullCompany.strengths)
    expect(jsonLd.knowsAbout).toEqual(['木造住宅, リフォーム'])
  })

  it('includes aggregateRating when reviewCount > 0', () => {
    const jsonLd = buildCompanyJsonLd(fullCompany, mockMembers, mockReviews, 2, BASE_URL)
    expect(jsonLd.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.5,
      reviewCount: 2,
      bestRating: 5,
      worstRating: 1,
    })
  })

  it('includes review array from reviews data', () => {
    const jsonLd = buildCompanyJsonLd(fullCompany, mockMembers, mockReviews, 2, BASE_URL)
    expect(jsonLd.review).toHaveLength(2)
    expect(jsonLd.review[0]).toEqual({
      '@type': 'Review',
      author: { '@type': 'Organization', name: 'レビュー企業A' },
      reviewRating: { '@type': 'Rating', ratingValue: 5, bestRating: 5, worstRating: 1 },
      reviewBody: '素晴らしい対応でした',
    })
  })

  it('omits aggregateRating and review when reviewCount is 0', () => {
    const jsonLd = buildCompanyJsonLd(minimalCompany, [], [], 0, BASE_URL)
    expect(jsonLd.aggregateRating).toBeUndefined()
    expect(jsonLd.review).toBeUndefined()
  })

  it('omits description when strengths is null', () => {
    const jsonLd = buildCompanyJsonLd(minimalCompany, [], [], 0, BASE_URL)
    expect(jsonLd.description).toBeUndefined()
  })

  it('omits knowsAbout when specialties is null', () => {
    const jsonLd = buildCompanyJsonLd(minimalCompany, [], [], 0, BASE_URL)
    expect(jsonLd.knowsAbout).toBeUndefined()
  })

  it('excludes reviews with null comment from review array', () => {
    const jsonLd = buildCompanyJsonLd(fullCompany, mockMembers, mockReviews, 2, BASE_URL)
    // Second review has null comment, should still be included but without reviewBody
    const nullCommentReview = jsonLd.review?.find(
      (r: Record<string, unknown>) => r.author && (r.author as Record<string, string>).name === 'レビュー企業B'
    )
    expect(nullCommentReview?.reviewBody).toBeUndefined()
  })

  it('handles special characters in company name', () => {
    const company = { ...fullCompany, name: 'テスト"建設<株式会社>' }
    const jsonLd = buildCompanyJsonLd(company, [], [], 0, BASE_URL)
    // JSON-LD should contain the raw name (escaping is handled by JSON.stringify)
    expect(jsonLd.name).toBe('テスト"建設<株式会社>')
  })

  it('sanitizes suspicious metadata and JSON-LD fields before export', () => {
    const suspiciousCompany: PublicCompanyData = {
      ...fullCompany,
      name: SUSPICIOUS_HEX,
      address: SUSPICIOUS_HEX,
      strengths: SUSPICIOUS_HEX,
      specialties: SUSPICIOUS_HEX
    }
    const suspiciousReviews: PublicReviewData[] = [
      {
        ...mockReviews[0],
        comment: SUSPICIOUS_HEX,
        reviewer: { name: SUSPICIOUS_HEX, logo_url: null }
      }
    ]

    const metadata = buildCompanyMetadata(suspiciousCompany, BASE_URL)
    const jsonLd = buildCompanyJsonLd(suspiciousCompany, mockMembers, suspiciousReviews, 1, BASE_URL)

    expect(metadata.title).toBe('企業情報 | 建設円陣')
    expect(metadata.description).not.toContain(SUSPICIOUS_HEX)
    expect(jsonLd.name).toBe('企業情報')
    expect(jsonLd.address).toBeUndefined()
    expect(jsonLd.description).toBeUndefined()
    expect(jsonLd.knowsAbout).toBeUndefined()
    expect(jsonLd.review).toEqual([
      {
        '@type': 'Review',
        author: { '@type': 'Organization', name: '不明' },
        reviewRating: { '@type': 'Rating', ratingValue: 5, bestRating: 5, worstRating: 1 }
      }
    ])
    expect(JSON.stringify(jsonLd)).not.toContain(SUSPICIOUS_HEX)
  })
})
