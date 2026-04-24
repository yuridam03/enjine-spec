// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

// --- Mocks ---

let resolveQueue: Array<{ data: unknown; error: unknown; count?: number }> = []
let resolveIndex = 0

function queueResponse(resp: { data: unknown; error: unknown; count?: number }) {
  resolveQueue.push(resp)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = [
  'from', 'select', 'eq', 'neq', 'order', 'limit',
]
chainMethods.forEach((method) => {
  mockSupabaseChain[method] = vi.fn(() => mockSupabaseChain)
})

mockSupabaseChain.single = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

// Make chain thenable for queries that don't end with .single() (e.g. count, list)
mockSupabaseChain.then = function <T>(
  onfulfilled?: (value: unknown) => T,
  onrejected?: (reason: unknown) => T
): Promise<T> {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null, count: 0 }
  return Promise.resolve(val).then(onfulfilled, onrejected)
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockSupabaseChain,
}))

// Import after mocks
import {
  fetchCompanyReviewCount,
  fetchCompanyMembers,
  fetchCompanyReviews,
} from '@/lib/public/company'

beforeEach(() => {
  vi.clearAllMocks()
  resolveQueue = []
  resolveIndex = 0
})

// ==============================
// fetchCompanyReviewCount
// ==============================
describe('fetchCompanyReviewCount', () => {
  const companyId = 'cmp_7Ks9mRtXvL2nQpW4jH6bYa'

  it('returns the review count for a company', async () => {
    queueResponse({ data: null, error: null, count: 5 })

    const count = await fetchCompanyReviewCount(companyId)
    expect(count).toBe(5)
    expect(mockSupabaseChain.from).toHaveBeenCalledWith('reviews')
    expect(mockSupabaseChain.select).toHaveBeenCalledWith('*', { count: 'exact', head: true })
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('target_company_id', companyId)
  })

  it('returns 0 when no reviews exist', async () => {
    queueResponse({ data: null, error: null, count: 0 })

    const count = await fetchCompanyReviewCount(companyId)
    expect(count).toBe(0)
  })

  it('returns 0 on error', async () => {
    queueResponse({ data: null, error: { message: 'db error' } })

    const count = await fetchCompanyReviewCount(companyId)
    expect(count).toBe(0)
  })
})

// ==============================
// fetchCompanyMembers
// ==============================
describe('fetchCompanyMembers', () => {
  const companyId = 'cmp_7Ks9mRtXvL2nQpW4jH6bYa'

  it('returns members with job_category and qualifications', async () => {
    const mockMembers = [
      { id: 'usr_aaaa0000000000000001', job_category: '電気工事士', qualifications: ['第一種電気工事士'] },
      { id: 'usr_aaaa0000000000000002', job_category: '管工事施工管理技士', qualifications: [] },
    ]
    queueResponse({ data: mockMembers, error: null })

    const result = await fetchCompanyMembers(companyId)
    expect(result).toEqual(mockMembers)
    expect(mockSupabaseChain.from).toHaveBeenCalledWith('users')
    expect(mockSupabaseChain.select).toHaveBeenCalledWith('id, job_category, qualifications')
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('company_id', companyId)
  })

  it('returns empty array when no members', async () => {
    queueResponse({ data: [], error: null })

    const result = await fetchCompanyMembers(companyId)
    expect(result).toEqual([])
  })

  it('normalizes null qualifications to empty array', async () => {
    const mockMembers = [
      { id: 'usr_aaaa0000000000000001', job_category: '電気工事士', qualifications: null },
    ]
    queueResponse({ data: mockMembers, error: null })

    const result = await fetchCompanyMembers(companyId)
    expect(result[0].qualifications).toEqual([])
  })

  it('returns empty array on error', async () => {
    queueResponse({ data: null, error: { message: 'db error' } })

    const result = await fetchCompanyMembers(companyId)
    expect(result).toEqual([])
  })
})

// ==============================
// fetchCompanyReviews
// ==============================
describe('fetchCompanyReviews', () => {
  const companyId = 'cmp_7Ks9mRtXvL2nQpW4jH6bYa'

  it('returns reviews with reviewer company info', async () => {
    const mockReviews = [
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
        reviewer: { name: 'レビュー企業B', logo_url: 'https://example.com/logo.png' },
        project: { title: 'リフォーム案件' },
      },
    ]
    queueResponse({ data: mockReviews, error: null })

    const result = await fetchCompanyReviews(companyId)
    expect(result).toEqual(mockReviews)
    expect(mockSupabaseChain.from).toHaveBeenCalledWith('reviews')
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('target_company_id', companyId)
    expect(mockSupabaseChain.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(mockSupabaseChain.limit).toHaveBeenCalledWith(20)
  })

  it('respects custom limit parameter', async () => {
    queueResponse({ data: [], error: null })

    await fetchCompanyReviews(companyId, 5)
    expect(mockSupabaseChain.limit).toHaveBeenCalledWith(5)
  })

  it('returns empty array when no reviews', async () => {
    queueResponse({ data: [], error: null })

    const result = await fetchCompanyReviews(companyId)
    expect(result).toEqual([])
  })

  it('returns empty array on error', async () => {
    queueResponse({ data: null, error: { message: 'db error' } })

    const result = await fetchCompanyReviews(companyId)
    expect(result).toEqual([])
  })
})
