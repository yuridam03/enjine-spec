// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

// --- Mocks ---

const mockNotFound = vi.fn()
vi.mock('next/navigation', () => ({
  notFound: () => {
    mockNotFound()
    throw new Error('NEXT_NOT_FOUND')
  }
}))

const mockCompany = {
  id: 'cmp_7Ks9mRtXvL2nQpW4jH6bYa',
  name: 'テスト建設株式会社',
  address: '東京都渋谷区',
  strengths: '丁寧な施工と迅速な対応',
  specialties: '木造住宅, リフォーム',
  logo_url: 'https://example.com/logo.png',
  photo_urls: [],
  average_rating: 4.5,
  identity_verification_status: 'verified',
  anti_social_check_status: 'cleared',
  referral_badge: 'gold'
}

const mockMembers = [
  {
    id: 'usr_aaaa0000000000000001',
    job_category: '電気工事士',
    qualifications: ['第一種電気工事士']
  },
  {
    id: 'usr_aaaa0000000000000002',
    job_category: '電気工事士',
    qualifications: ['第二種電気工事士']
  },
  { id: 'usr_aaaa0000000000000003', job_category: '管工事施工管理技士', qualifications: [] }
]

const mockReviews = [
  {
    id: 'rev_aaaa0000000000000001',
    rating: 5,
    comment: '素晴らしい対応でした',
    created_at: '2026-03-14T00:00:00Z',
    reviewer: { name: 'レビュー企業A', logo_url: null },
    project: { title: '住宅建設プロジェクト' }
  }
]

vi.mock('@/lib/public/company', () => ({
  fetchPublicCompany: vi.fn(),
  fetchCompanyReviewCount: vi.fn(),
  fetchCompanyMembers: vi.fn(),
  fetchCompanyReviews: vi.fn()
}))

vi.mock('@/lib/seo/company', () => ({
  getBaseUrl: vi.fn(() => 'https://enjine.example.com'),
  buildCompanyMetadata: vi.fn(() => ({
    title: 'テスト建設株式会社 | 建設円陣',
    description: 'テスト建設株式会社の企業情報。'
  })),
  buildCompanyJsonLd: vi.fn(() => ({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'テスト建設株式会社'
  }))
}))

import {
  fetchPublicCompany,
  fetchCompanyReviewCount,
  fetchCompanyMembers,
  fetchCompanyReviews
} from '@/lib/public/company'
import { buildCompanyMetadata, buildCompanyJsonLd } from '@/lib/seo/company'
import CompanyPublicPage, { generateMetadata } from '@/app/(public)/companies/[id]/page'

const mockedFetchPublicCompany = vi.mocked(fetchPublicCompany)
const mockedFetchReviewCount = vi.mocked(fetchCompanyReviewCount)
const mockedFetchMembers = vi.mocked(fetchCompanyMembers)
const mockedFetchReviews = vi.mocked(fetchCompanyReviews)

beforeEach(() => {
  vi.clearAllMocks()
  process.env.NEXT_PUBLIC_BASE_URL = 'https://enjine.example.com'
})

// ==============================
// generateMetadata
// ==============================
describe('generateMetadata', () => {
  it('returns metadata for valid company', async () => {
    mockedFetchPublicCompany.mockResolvedValue(mockCompany)
    mockedFetchReviewCount.mockResolvedValue(1)

    const params = Promise.resolve({ id: mockCompany.id })
    const meta = await generateMetadata({ params })

    expect(meta.title).toBe('テスト建設株式会社 | 建設円陣')
    expect(buildCompanyMetadata).toHaveBeenCalled()
  })

  it('returns not-found metadata when company is null', async () => {
    mockedFetchPublicCompany.mockResolvedValue(null)

    const params = Promise.resolve({ id: 'cmp_7Ks9mRtXvL2nQpW4jH6bYa' })
    const meta = await generateMetadata({ params })

    expect(meta.title).toBe('企業が見つかりません | 建設円陣')
  })
})

// ==============================
// CompanyPublicPage
// ==============================
describe('CompanyPublicPage', () => {
  it('calls notFound when company is null', async () => {
    mockedFetchPublicCompany.mockResolvedValue(null)

    const params = Promise.resolve({ id: 'cmp_7Ks9mRtXvL2nQpW4jH6bYa' })

    await expect(CompanyPublicPage({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(mockNotFound).toHaveBeenCalled()
  })

  it('renders company info sections for valid company', async () => {
    mockedFetchPublicCompany.mockResolvedValue(mockCompany)
    mockedFetchReviewCount.mockResolvedValue(1)
    mockedFetchMembers.mockResolvedValue(mockMembers)
    mockedFetchReviews.mockResolvedValue(mockReviews)

    const params = Promise.resolve({ id: mockCompany.id })
    const result = await CompanyPublicPage({ params })

    // Verify the component returns a valid React element
    expect(result).toBeDefined()
    expect(result.props).toBeDefined()
  })

  it('calls fetchCompanyMembers and fetchCompanyReviews', async () => {
    mockedFetchPublicCompany.mockResolvedValue(mockCompany)
    mockedFetchReviewCount.mockResolvedValue(1)
    mockedFetchMembers.mockResolvedValue(mockMembers)
    mockedFetchReviews.mockResolvedValue(mockReviews)

    const params = Promise.resolve({ id: mockCompany.id })
    await CompanyPublicPage({ params })

    expect(mockedFetchMembers).toHaveBeenCalledWith(mockCompany.id)
    expect(mockedFetchReviews).toHaveBeenCalledWith(mockCompany.id)
  })

  it('calls buildCompanyJsonLd with correct args', async () => {
    mockedFetchPublicCompany.mockResolvedValue(mockCompany)
    mockedFetchReviewCount.mockResolvedValue(1)
    mockedFetchMembers.mockResolvedValue(mockMembers)
    mockedFetchReviews.mockResolvedValue(mockReviews)

    const params = Promise.resolve({ id: mockCompany.id })
    await CompanyPublicPage({ params })

    expect(buildCompanyJsonLd).toHaveBeenCalledWith(
      mockCompany,
      mockMembers,
      mockReviews,
      1,
      'https://enjine.example.com'
    )
  })

  it('renders the anti-social badge for verified companies as well as legacy cleared ones', async () => {
    mockedFetchPublicCompany.mockResolvedValue({
      ...mockCompany,
      anti_social_check_status: 'verified'
    })
    mockedFetchReviewCount.mockResolvedValue(1)
    mockedFetchMembers.mockResolvedValue(mockMembers)
    mockedFetchReviews.mockResolvedValue(mockReviews)

    const params = Promise.resolve({ id: mockCompany.id })
    const result = await CompanyPublicPage({ params })
    const html = renderToStaticMarkup(result)

    expect(html).toContain('反社チェック済み')
  })

  it('keeps JSON-LD escaped inside the script tag', async () => {
    mockedFetchPublicCompany.mockResolvedValue(mockCompany)
    mockedFetchReviewCount.mockResolvedValue(1)
    mockedFetchMembers.mockResolvedValue(mockMembers)
    mockedFetchReviews.mockResolvedValue(mockReviews)
    vi.mocked(buildCompanyJsonLd).mockReturnValue({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: '</script><p>露出</p>'
    })

    const params = Promise.resolve({ id: mockCompany.id })
    const result = await CompanyPublicPage({ params })
    const html = renderToStaticMarkup(result)

    expect(html).toContain('application/ld+json')
    expect(html).toContain('\\u003c/script\\u003e\\u003cp\\u003e露出\\u003c/p\\u003e')
    expect(html).not.toContain('</script><p>露出</p>')
  })
})
