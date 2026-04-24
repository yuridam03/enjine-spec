/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  buildProjectSearchParams,
  buildProjectVerifiedCompanyOrClause,
  canonicalizeProjectSearchParams,
  DEFAULT_PROJECT_SEARCH_FILTERS,
  parseProjectSearchFilterValues,
  parseSearchParams,
  parseCompensationAmount,
  projectSearchResultToResponse,
  projectDetailToResponse,
} from '@/lib/projects/search'

// =====================
// parseSearchParams
// =====================
describe('parseSearchParams', () => {
  it('returns defaults when no params provided', () => {
    const params = new URLSearchParams()
    const result = parseSearchParams(params)

    expect(result.sort).toBe('newest')
    expect(result.limit).toBe(20)
    expect(result.jobCategory).toBeUndefined()
    expect(result.location).toBeUndefined()
    expect(result.compensationMin).toBeUndefined()
    expect(result.compensationMax).toBeUndefined()
    expect(result.dateFrom).toBeUndefined()
    expect(result.dateTo).toBeUndefined()
    expect(result.verifiedOnly).toBe(true)
    expect(result.cursor).toBeUndefined()
  })

  it('parses all valid params', () => {
    const params = new URLSearchParams({
      jobCategory: '大工',
      location: '東京都',
      compensationMin: '15000',
      compensationMax: '30000',
      dateFrom: '2026-04-01',
      dateTo: '2026-06-30',
      sort: 'compensation_desc',
      cursor: 'prj_TEST000000000000000001',
      limit: '10',
    })
    const result = parseSearchParams(params)

    expect(result.jobCategory).toBe('大工')
    expect(result.location).toBe('東京都')
    expect(result.compensationMin).toBe(15000)
    expect(result.compensationMax).toBe(30000)
    expect(result.dateFrom).toBe('2026-04-01')
    expect(result.dateTo).toBe('2026-06-30')
    expect(result.verifiedOnly).toBe(true)
    expect(result.sort).toBe('compensation_desc')
    expect(result.cursor).toBe('prj_TEST000000000000000001')
    expect(result.limit).toBe(10)
  })

  it('parses explicit verifiedOnly=false', () => {
    const params = new URLSearchParams({ verifiedOnly: 'false' })
    expect(parseSearchParams(params).verifiedOnly).toBe(false)
  })

  // limit range
  it('clamps limit to max 50', () => {
    const params = new URLSearchParams({ limit: '100' })
    expect(parseSearchParams(params).limit).toBe(50)
  })

  it('clamps limit to min 1', () => {
    const params = new URLSearchParams({ limit: '0' })
    expect(parseSearchParams(params).limit).toBe(1)
  })

  it('uses default limit for non-numeric value', () => {
    const params = new URLSearchParams({ limit: 'abc' })
    expect(parseSearchParams(params).limit).toBe(20)
  })

  it('uses default limit for negative value', () => {
    const params = new URLSearchParams({ limit: '-5' })
    expect(parseSearchParams(params).limit).toBe(1)
  })

  // sort
  it('falls back to newest for invalid sort', () => {
    const params = new URLSearchParams({ sort: 'invalid' })
    expect(parseSearchParams(params).sort).toBe('newest')
  })

  it('accepts compensation_desc sort', () => {
    const params = new URLSearchParams({ sort: 'compensation_desc' })
    expect(parseSearchParams(params).sort).toBe('compensation_desc')
  })

  it('accepts recommended sort', () => {
    const params = new URLSearchParams({ sort: 'recommended' })
    expect(parseSearchParams(params).sort).toBe('recommended')
  })

  // date validation
  it('ignores invalid dateFrom format', () => {
    const params = new URLSearchParams({ dateFrom: '2026/04/01' })
    expect(parseSearchParams(params).dateFrom).toBeUndefined()
  })

  it('ignores invalid dateTo format', () => {
    const params = new URLSearchParams({ dateTo: 'not-a-date' })
    expect(parseSearchParams(params).dateTo).toBeUndefined()
  })

  it('accepts valid YYYY-MM-DD dates', () => {
    const params = new URLSearchParams({ dateFrom: '2026-04-01', dateTo: '2026-06-30' })
    const result = parseSearchParams(params)
    expect(result.dateFrom).toBe('2026-04-01')
    expect(result.dateTo).toBe('2026-06-30')
  })

  // compensationMin/Max
  it('ignores NaN compensationMin', () => {
    const params = new URLSearchParams({ compensationMin: 'abc' })
    expect(parseSearchParams(params).compensationMin).toBeUndefined()
  })

  it('ignores negative compensationMin', () => {
    const params = new URLSearchParams({ compensationMin: '-100' })
    expect(parseSearchParams(params).compensationMin).toBeUndefined()
  })

  it('ignores NaN compensationMax', () => {
    const params = new URLSearchParams({ compensationMax: 'xyz' })
    expect(parseSearchParams(params).compensationMax).toBeUndefined()
  })

  it('parses valid compensation values', () => {
    const params = new URLSearchParams({ compensationMin: '10000', compensationMax: '50000' })
    const result = parseSearchParams(params)
    expect(result.compensationMin).toBe(10000)
    expect(result.compensationMax).toBe(50000)
  })

  // empty strings
  it('ignores empty string params', () => {
    const params = new URLSearchParams({ jobCategory: '', location: '' })
    const result = parseSearchParams(params)
    expect(result.jobCategory).toBeUndefined()
    expect(result.location).toBeUndefined()
  })
})

// =====================
// parseCompensationAmount
// =====================
describe('parseCompensationAmount', () => {
  it('extracts amount from "日当 25,000円"', () => {
    expect(parseCompensationAmount('日当 25,000円')).toBe(25000)
  })

  it('extracts amount from "月給 400,000円"', () => {
    expect(parseCompensationAmount('月給 400,000円')).toBe(400000)
  })

  it('extracts amount from "日給18,000円"', () => {
    expect(parseCompensationAmount('日給18,000円')).toBe(18000)
  })

  it('returns null for "応相談"', () => {
    expect(parseCompensationAmount('応相談')).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(parseCompensationAmount('')).toBeNull()
  })

  it('extracts first number from "月給 300,000〜400,000円"', () => {
    expect(parseCompensationAmount('月給 300,000〜400,000円')).toBe(300000)
  })

  it('extracts plain number', () => {
    expect(parseCompensationAmount('15000')).toBe(15000)
  })

  it('returns null for null input', () => {
    expect(parseCompensationAmount(null)).toBeNull()
  })

  it('returns null for undefined input', () => {
    expect(parseCompensationAmount(undefined)).toBeNull()
  })
})

// =====================
// projectSearchResultToResponse
// =====================
describe('projectSearchResultToResponse', () => {
  const mockRow = {
    id: 'prj_TEST000000000000000001',
    company_id: 'cmp_TEST000000000000000001',
    title: '外壁塗装工事',
    description: '3階建てビルの外壁塗装作業。長い説明文がここに入ります。',
    required_job_categories: ['塗装工'],
    required_headcount: 5,
    location: '東京都新宿区',
    start_date: '2026-04-01',
    end_date: '2026-04-30',
    recruitment_deadline: '2026-04-20',
    building_type: '木造',
    compensation: '日給18,000円',
    status: 'published',
    created_at: '2026-03-13T00:00:00Z',
    company: { id: 'cmp_TEST000000000000000001', name: 'テスト建設株式会社', logo_url: 'https://example.com/logo.png' },
  }

  it('converts snake_case to camelCase', () => {
    const result = projectSearchResultToResponse(mockRow)
    expect(result.id).toBe('prj_TEST000000000000000001')
    expect(result.companyId).toBe('cmp_TEST000000000000000001')
    expect(result.companyName).toBe('テスト建設株式会社')
    expect(result.companyLogoUrl).toBe('https://example.com/logo.png')
    expect(result.recruitmentDeadline).toBe('2026-04-20')
    expect(result.buildingType).toBe('木造')
    expect(result.title).toBe('外壁塗装工事')
    expect(result.description).toBe('3階建てビルの外壁塗装作業。長い説明文がここに入ります。')
    expect(result.requiredJobCategories).toEqual(['塗装工'])
    expect(result.requiredHeadcount).toBe(5)
    expect(result.location).toBe('東京都新宿区')
    expect(result.startDate).toBe('2026-04-01')
    expect(result.endDate).toBe('2026-04-30')
    expect(result.compensation).toBe('日給18,000円')
    expect(result.status).toBe('published')
    expect(result.createdAt).toBe('2026-03-13T00:00:00Z')
  })

  it('handles null required_job_categories', () => {
    const row = { ...mockRow, required_job_categories: null }
    expect(projectSearchResultToResponse(row).requiredJobCategories).toEqual([])
  })

  it('handles missing company', () => {
    const row = { ...mockRow, company: null }
    expect(projectSearchResultToResponse(row).companyName).toBe('')
  })

  it('accepts joined rows that use the companies key', () => {
    const row = {
      ...mockRow,
      company: undefined,
      companies: { id: 'cmp_TEST000000000000000001', name: '別名テスト建設株式会社' },
    }

    expect(projectSearchResultToResponse(row).companyName).toBe('別名テスト建設株式会社')
  })
})

describe('project search query-state helpers', () => {
  it('serializes verifiedOnly=false as an explicit opt-out only', () => {
    const params = buildProjectSearchParams({
      ...DEFAULT_PROJECT_SEARCH_FILTERS,
      verifiedOnly: false,
    })

    expect(params.toString()).toBe('verifiedOnly=false')
  })

  it('canonicalizes verifiedOnly=true away from project search URLs', () => {
    const params = canonicalizeProjectSearchParams(
      new URLSearchParams({
        verifiedOnly: 'true',
        sort: 'compensation_desc',
      }),
    )

    expect(params.toString()).toBe('sort=compensation_desc')
  })

  it('preserves recommended sort in canonical params', () => {
    const params = canonicalizeProjectSearchParams(new URLSearchParams({ sort: 'recommended' }))
    expect(params.get('sort')).toBe('recommended')
  })

  it('round-trips filter values from query params', () => {
    const filters = parseProjectSearchFilterValues(
      new URLSearchParams({
        location: '東京都',
        verifiedOnly: 'false',
      }),
    )

    expect(filters).toEqual({
      ...DEFAULT_PROJECT_SEARCH_FILTERS,
      location: '東京都',
      verifiedOnly: false,
    })
  })

  it('builds the company verification OR clause with identity, antisocial, and referral', () => {
    const clause = buildProjectVerifiedCompanyOrClause(new Date('2026-04-07T00:00:00.000Z'))

    expect(clause).toContain('identity_verification_status.eq.verified')
    expect(clause).toContain('anti_social_check_status.eq.verified')
    expect(clause).toContain('anti_social_check_expires_at.gt.2026-03-08T00:00:00.000Z')
    expect(clause).toContain('referral_badge.not.is.null')
  })
})

// =====================
// projectDetailToResponse
// =====================
describe('projectDetailToResponse', () => {
  const mockRow = {
    id: 'prj_TEST000000000000000001',
    company_id: 'cmp_TEST000000000000000001',
    created_by_user_id: 'usr_TEST000000000000000001',
    title: '外壁塗装工事',
    description: '3階建てビルの外壁塗装作業。',
    required_job_categories: ['塗装工'],
    required_headcount: 5,
    location: '東京都新宿区',
    start_date: '2026-04-01',
    end_date: '2026-04-30',
    compensation: '日給18,000円',
    required_qualifications: ['足場の組立て等作業主任者'],
    required_experience_years: 3,
    status: 'published',
    rejection_reason: null,
    created_at: '2026-03-13T00:00:00Z',
    updated_at: '2026-03-13T00:00:00Z',
    company: {
      id: 'cmp_TEST000000000000000001',
      name: 'テスト建設株式会社',
      address: '東京都新宿区西新宿1-1-1',
      strengths: '高品質な施工',
      specialties: '外壁塗装',
      logo_url: 'https://example.com/logo.png',
      photo_urls: ['https://example.com/photo1.jpg'],
      average_rating: 4.5,
      identity_verification_status: 'verified',
      anti_social_check_status: 'verified',
      referral_badge: 'gold',
      business_category_large_codes: [],
      business_category_small_codes: [],
      website_url: 'https://example.com',
      service_area_prefectures: ['東京都', '神奈川県'],
    },
  }

  it('includes project and company info', () => {
    const result = projectDetailToResponse(mockRow)
    expect(result.id).toBe('prj_TEST000000000000000001')
    expect(result.title).toBe('外壁塗装工事')
    expect(result.company).toBeDefined()
    expect(result.company!.id).toBe('cmp_TEST000000000000000001')
    expect(result.company!.name).toBe('テスト建設株式会社')
    expect(result.company!.address).toBe('東京都新宿区西新宿1-1-1')
    expect(result.company!.strengths).toBe('高品質な施工')
    expect(result.company!.specialties).toBe('外壁塗装')
    expect(result.company!.logoUrl).toBe('https://example.com/logo.png')
    expect(result.company!.photoUrls).toEqual(['https://example.com/photo1.jpg'])
    expect(result.company!.averageRating).toBe(4.5)
    expect(result.company!.identityVerificationStatus).toBe('verified')
    expect(result.company!.antiSocialCheckStatus).toBe('verified')
    expect(result.company!.referralBadge).toBe('gold')
    expect(result.company!.websiteUrl).toBe('https://example.com')
    expect(result.company!.serviceAreaLine).toBe('東京都、神奈川県')
  })

  it('handles null company', () => {
    const row = { ...mockRow, company: null }
    const result = projectDetailToResponse(row)
    expect(result.company).toBeNull()
  })

  it('handles null photo_urls in company', () => {
    const row = {
      ...mockRow,
      company: { ...mockRow.company, photo_urls: null },
    }
    const result = projectDetailToResponse(row)
    expect(result.company!.photoUrls).toEqual([])
  })
})
