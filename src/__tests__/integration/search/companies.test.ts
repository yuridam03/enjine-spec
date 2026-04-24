/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock with RPC support ---
function createSupabaseMock() {
  let rpcResults: { data: unknown; error: unknown }[] = []
  let rpcIndex = 0

  const rpc = vi.fn(async () => {
    const r = rpcResults[rpcIndex] ?? { data: null, error: null }
    rpcIndex++
    return r
  })

  return {
    rpc,
    setRpcResults(r: { data: unknown; error: unknown }[]) {
      rpcResults = r
      rpcIndex = 0
    },
    reset() {
      rpcResults = []
      rpcIndex = 0
      rpc.mockClear()
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc: supabaseMock.rpc,
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'

const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U_test',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const mockRpcResult = {
  companies: [
    {
      id: 'cmp_TEST000000000000000001',
      name: 'テスト建設',
      address: '東京都渋谷区',
      strengths: '高品質な施工',
      specialties: '木造建築',
      logo_url: 'https://example.com/logo.png',
      photo_urls: ['https://example.com/p1.jpg'],
      receiving_interest: 'urgent',
      receiving_interest_set_at: '2026-03-01T00:00:00Z',
      identity_verification_status: 'verified',
      anti_social_check_status: 'verified',
      referral_badge: 'gold',
      average_rating: 4.5,
      created_at: '2026-01-01T00:00:00Z',
      users: [
        {
          id: 'usr_TEST000000000000000001',
          display_name: '山田太郎',
          avatar_url: null,
          job_category: '大工',
          qualifications: ['一級建築士'],
        },
      ],
    },
    {
      id: 'cmp_TEST000000000000000002',
      name: '大阪建設',
      address: '大阪府大阪市',
      strengths: null,
      specialties: null,
      logo_url: null,
      photo_urls: null,
      receiving_interest: 'soon',
      receiving_interest_set_at: '2026-02-01T00:00:00Z',
      identity_verification_status: 'pending',
      anti_social_check_status: 'pending',
      referral_badge: null,
      average_rating: 3.0,
      created_at: '2026-02-01T00:00:00Z',
      users: [
        {
          id: 'usr_TEST000000000000000002',
          display_name: '田中次郎',
          avatar_url: null,
          job_category: '電気工事士',
          qualifications: ['電気工事士'],
        },
      ],
    },
  ],
  total: 2,
}

function createGetRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

describe('GET /api/search/companies', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  // --- Auth tests ---
  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/search/companies/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/companies')
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { GET } = await import('@/app/api/search/companies/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/companies')
    )

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Phone verification required')
  })

  // --- Validation tests ---
  it('returns 400 for invalid sort value', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/search/companies/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/companies?sort=invalid')
    )

    expect(response.status).toBe(400)
  })

  it('returns 400 for invalid receivingInterest', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/search/companies/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/companies?receivingInterest=bad')
    )

    expect(response.status).toBe(400)
  })

  // --- Success tests ---
  it('returns search results without filters (default sort)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([{ data: mockRpcResult, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/companies')
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.companies).toHaveLength(2)
    expect(data.total).toBe(2)
    expect(data.page).toBe(1)
    expect(data.limit).toBe(20)

    // Verify camelCase conversion
    expect(data.companies[0].receivingInterest).toBe('urgent')
    expect(data.companies[0].logoUrl).toBe('https://example.com/logo.png')
    expect(data.companies[0].users[0].displayName).toBe('山田太郎')
  })

  it('passes correct RPC parameters for filters', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([{ data: { companies: [], total: 0 }, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    await GET(
      createGetRequest(
        'http://localhost:3000/api/search/companies?jobCategory=大工&location=東京&receivingInterest=urgent&sort=rating&page=2&limit=10'
      )
    )

    expect(supabaseMock.rpc).toHaveBeenCalledWith('search_companies_and_users', {
      p_job_category: '大工',
      p_qualifications: null,
      p_construction_content: null,
      p_construction_count_min: null,
      p_construction_experience_min: null,
      p_receiving_interest: 'urgent',
      p_location: '東京',
      p_available_from: null,
      p_available_to: null,
      p_identity_verified: false,
      p_anti_social_checked: false,
      p_has_referral_badge: false,
      p_has_any_badge: true,
      p_badge_types: null,
      p_sort: 'rating',
      p_limit: 10,
      p_offset: 10, // (page 2 - 1) * limit 10
    })
  })

  it('passes qualifications as array', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([{ data: { companies: [], total: 0 }, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    await GET(
      createGetRequest(
        'http://localhost:3000/api/search/companies?qualifications=一級建築士,電気工事士'
      )
    )

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = supabaseMock.rpc.mock.calls[0] as any[]
    expect(call[1].p_qualifications).toEqual(['一級建築士', '電気工事士'])
  })

  it('handles empty result', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([{ data: { companies: [], total: 0 }, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/companies')
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.companies).toEqual([])
    expect(data.total).toBe(0)
  })

  it('does not include non-public fields in response', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const rpcWithExtra = {
      companies: [
        {
          ...mockRpcResult.companies[0],
          contact_info: 'secret@example.com',
          referral_code: 'ABC123',
          construction_license_number: '123456',
        },
      ],
      total: 1,
    }
    supabaseMock.setRpcResults([{ data: rpcWithExtra, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/companies')
    )

    const data = await response.json()
    const company = data.companies[0]
    expect(company).not.toHaveProperty('contactInfo')
    expect(company).not.toHaveProperty('referralCode')
    expect(company).not.toHaveProperty('constructionLicenseNumber')
  })

  it('allows user without company to search', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: null,
    })
    supabaseMock.setRpcResults([{ data: { companies: [], total: 0 }, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/companies')
    )

    expect(response.status).toBe(200)
  })

  it('returns 500 on RPC error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([{ data: null, error: { message: 'DB error' } }])

    const { GET } = await import('@/app/api/search/companies/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/companies')
    )

    expect(response.status).toBe(500)
  })

  it('passes date filters correctly', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([{ data: { companies: [], total: 0 }, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    await GET(
      createGetRequest(
        'http://localhost:3000/api/search/companies?availableFrom=2026-04-01&availableTo=2026-04-30'
      )
    )

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = supabaseMock.rpc.mock.calls[0] as any[]
    expect(call[1].p_available_from).toBe('2026-04-01')
    expect(call[1].p_available_to).toBe('2026-04-30')
  })

  it('normalizes explicit verifiedOnly and badgeTypes filters', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([{ data: { companies: [], total: 0 }, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    await GET(
      createGetRequest(
        'http://localhost:3000/api/search/companies?verifiedOnly=false&badgeTypes=ccus,insurance'
      )
    )

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = supabaseMock.rpc.mock.calls[0] as any[]
    expect(call[1].p_identity_verified).toBe(false)
    expect(call[1].p_anti_social_checked).toBe(false)
    expect(call[1].p_has_referral_badge).toBe(false)
    expect(call[1].p_has_any_badge).toBe(false)
    expect(call[1].p_badge_types).toEqual(['ccus', 'insurance'])
  })

  it('treats legacy badge params as verifiedOnly=true', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([{ data: { companies: [], total: 0 }, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    await GET(
      createGetRequest(
        'http://localhost:3000/api/search/companies?identityVerified=true&hasReferralBadge=true'
      )
    )

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = supabaseMock.rpc.mock.calls[0] as any[]
    expect(call[1].p_has_any_badge).toBe(true)
  })

  it('passes construction content and null count/experience to RPC', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([{ data: { companies: [], total: 0 }, error: null }])

    const { GET } = await import('@/app/api/search/companies/route')
    await GET(
      createGetRequest(
        'http://localhost:3000/api/search/companies?constructionContent=木造'
      )
    )

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = supabaseMock.rpc.mock.calls[0] as any[]
    expect(call[1].p_construction_content).toBe('木造')
    expect(call[1].p_construction_count_min).toBeNull()
    expect(call[1].p_construction_experience_min).toBeNull()
  })
})
