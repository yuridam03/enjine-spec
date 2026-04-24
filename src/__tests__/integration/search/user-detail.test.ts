/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock ---
function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown }[] = []
  let resultIndex = 0

  function nextResult() {
    const r = results[resultIndex] ?? { data: null, error: null }
    resultIndex++
    return r
  }

  const chainMethods = [
    'select', 'insert', 'update', 'delete',
    'eq', 'neq', 'is', 'gt', 'gte', 'lt', 'lte',
    'limit', 'order',
  ] as const

  function buildChain(table: string): Record<string, unknown> {
    const chain: Record<string, unknown> = {}
    for (const m of chainMethods) {
      chain[m] = (...args: unknown[]) => {
        calls.push({ table, method: m, args })
        return chain
      }
    }
    chain.single = async () => nextResult()
    chain.maybeSingle = async () => nextResult()
    chain.then = (resolve: (v: unknown) => void) => resolve(nextResult())
    return chain
  }

  const from = vi.fn((table: string) => buildChain(table))

  return {
    from,
    calls,
    setResults(r: { data: unknown; error: unknown }[]) {
      results = r
      resultIndex = 0
    },
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      from.mockClear()
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const TARGET_USER_ID = 'usr_TEST000000000000000001'

const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U_test',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const mockTargetUser = {
  id: TARGET_USER_ID,
  company_id: 'cmp_TEST000000000000000001',
  display_name: '山田太郎',
  avatar_url: 'https://example.com/avatar.jpg',
  job_category: '大工',
  qualifications: ['一級建築士'],
  phone_number: '09012345678',
  phone_verified: true,
  line_user_id: 'U_target',
  role: 'member',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-03-01T00:00:00Z',
}

const mockCompany = {
  id: 'cmp_TEST000000000000000001',
  name: 'テスト建設株式会社',
  address: '東京都渋谷区',
  contact_info: 'secret@example.com',
  contact_notes: '備考テキスト',
  website_url: 'https://example.com',
  instagram_url: null,
  x_url: null,
  facebook_url: null,
  capital_amount: 50000000,
  construction_license_number: '123456',
  strengths: '高品質な施工',
  specialties: '木造建築',
  logo_url: 'https://example.com/logo.png',
  photo_urls: ['https://example.com/p1.jpg'],
  status: 'active',
  receiving_interest: 'urgent',
  receiving_interest_set_at: '2026-03-01T00:00:00Z',
  identity_verification_status: 'verified',
  anti_social_check_status: 'verified',
  anti_social_check_expires_at: null,
  referral_code: 'ABC123',
  referral_count: 10,
  referral_badge: 'gold',
  average_rating: 4.5,
  rejection_reason: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-03-01T00:00:00Z',
}

function createGetRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

describe('GET /api/search/users/[id]', () => {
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

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/search/users/${TARGET_USER_ID}`),
      { params: Promise.resolve({ id: TARGET_USER_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/search/users/${TARGET_USER_ID}`),
      { params: Promise.resolve({ id: TARGET_USER_ID }) }
    )

    expect(response.status).toBe(403)
  })

  // --- ID validation ---
  it('returns 400 for invalid user ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/search/users/invalid-id'),
      { params: Promise.resolve({ id: 'invalid-id' }) }
    )

    expect(response.status).toBe(400)
  })

  it('returns 400 for non-usr prefix ID', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/search/users/cmp_TEST000000000000000001`),
      { params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }) }
    )

    expect(response.status).toBe(400)
  })

  // --- Success ---
  it('returns company detail for the searched user company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockTargetUser, error: null },
      { data: mockCompany, error: null },
    ])

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/search/users/${TARGET_USER_ID}`),
      { params: Promise.resolve({ id: TARGET_USER_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()

    expect(data.company.name).toBe('テスト建設株式会社')
    expect(data.company.receivingInterest).toBe('urgent')
    expect(data.company.averageRating).toBe(4.5)
    expect(data.company.websiteUrl).toBe('https://example.com')
    expect(data.company.contactNotes).toBe('備考テキスト')
    expect(data.company.capitalAmount).toBe(50000000)
    expect(data.company.photoUrls).toEqual(['https://example.com/p1.jpg'])
    expect(data).not.toHaveProperty('user')
    expect(data).not.toHaveProperty('constructionRecords')
  })

  it('excludes non-public company fields', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockTargetUser, error: null },
      { data: mockCompany, error: null },
    ])

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/search/users/${TARGET_USER_ID}`),
      { params: Promise.resolve({ id: TARGET_USER_ID }) }
    )

    const data = await response.json()
    expect(data.company).not.toHaveProperty('contactInfo')
    expect(data.company).not.toHaveProperty('referralCode')
    expect(data.company).not.toHaveProperty('constructionLicenseNumber')
    expect(data.company).not.toHaveProperty('referralCount')
    expect(data.company).not.toHaveProperty('rejectionReason')
    expect(data.company).not.toHaveProperty('status')
  })

  // --- 404 cases ---
  it('returns 404 for non-existent user', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } },
    ])

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/search/users/${TARGET_USER_ID}`),
      { params: Promise.resolve({ id: TARGET_USER_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for phone_verified=false user', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    // phone_verified=false means .eq('phone_verified', true).single() fails
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } },
    ])

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/search/users/${TARGET_USER_ID}`),
      { params: Promise.resolve({ id: TARGET_USER_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for user without company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { ...mockTargetUser, company_id: null }, error: null },
    ])

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/search/users/${TARGET_USER_ID}`),
      { params: Promise.resolve({ id: TARGET_USER_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for user in non-active company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockTargetUser, error: null },
      // company query fails because status != 'active'
      { data: null, error: { message: 'not found' } },
    ])

    const { GET } = await import('@/app/api/search/users/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/search/users/${TARGET_USER_ID}`),
      { params: Promise.resolve({ id: TARGET_USER_ID }) }
    )

    expect(response.status).toBe(404)
  })
})
