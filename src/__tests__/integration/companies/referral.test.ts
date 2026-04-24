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
  let rpcResults: { data: unknown; error: unknown }[] = []
  let rpcIndex = 0

  function nextResult() {
    const r = results[resultIndex] ?? { data: null, error: null }
    resultIndex++
    return r
  }

  const chainMethods = [
    'select',
    'insert',
    'update',
    'delete',
    'eq',
    'neq',
    'is',
    'in',
    'gt',
    'lt',
    'limit',
    'order',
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

  const rpc = vi.fn(async () => {
    const r = rpcResults[rpcIndex] ?? { data: null, error: null }
    rpcIndex++
    return r
  })

  return {
    from,
    rpc,
    calls,
    setResults(r: { data: unknown; error: unknown }[]) {
      results = r
      resultIndex = 0
    },
    setRpcResults(r: { data: unknown; error: unknown }[]) {
      rpcResults = r
      rpcIndex = 0
    },
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      rpcResults = []
      rpcIndex = 0
      from.mockClear()
      rpc.mockClear()
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
    rpc: supabaseMock.rpc,
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

vi.mock('@/lib/auth/jwt', () => ({
  signJWT: vi.fn().mockResolvedValue('mock-jwt-token'),
  JWT_COOKIE_NAME: 'enjine_session',
  cookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 604800,
  },
}))

const mockGetCurrentAdmin = vi.fn()
vi.mock('@/lib/auth/admin-session', () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
}))

vi.mock('@/lib/notifications/service', () => ({
  createNotificationsForCompany: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/lib/notifications/line-messaging', () => ({
  sendLineNotification: vi.fn().mockResolvedValue(undefined),
  sendLineNotificationsForCompany: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/lib/id', async () => {
  let counter = 0
  return {
    generatePrefixedId: (prefix: string) => `${prefix}_TEST${String(++counter).padStart(18, '0')}`,
    ID_PREFIXES: {
      company: 'cmp',
      user: 'usr',
      referral: 'rfrl',
      notification: 'ntf',
    },
    isValidPrefixedId: (value: string, prefix?: string) => {
      if (prefix && !value.startsWith(prefix + '_')) return false
      return /^[a-z]{3,4}_/.test(value)
    },
  }
})

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const REFERRER_COMPANY_ID = 'cmp_SEED000000000000000002'
const REFERRED_COMPANY_ID = 'cmp_SEED000000000000000003'
const TEST_ADMIN_ID = 'adm_SEED000000000000000001'

const adminUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U_test',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const memberUser = {
  ...adminUser,
  role: 'member' as const,
}

const noCompanyUser = {
  user_id: TEST_USER_ID,
  company_id: null as string | null,
  line_user_id: 'U_test',
  role: 'member' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const otherCompanyAdmin = {
  user_id: 'usr_SEED000000000000000099',
  company_id: 'cmp_SEED000000000000000099',
  line_user_id: 'U_other',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

// --- Helpers ---
function createGetRequest(url: string) {
  return new NextRequest(`http://localhost:3000${url}`, { method: 'GET' })
}

function createPostRequest(url: string, body?: object) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
}

// --- Tests ---

describe('POST /api/companies — referralCode handling', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it('creates company with referralCode and records referral', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)

    const createdCompanyRow = {
      id: 'cmp_NEWCOMPANY0000000001',
      name: 'テスト建設',
      address: '東京都',
      contact_info: '03-0000-0000',
      construction_license_number: null,
      strengths: null,
      specialties: null,
      logo_url: null,
      photo_urls: [],
      status: 'provisional',
      receiving_interest: 'if_timing',
      receiving_interest_set_at: '2026-03-14T00:00:00Z',
      identity_verification_status: 'none',
      stripe_identity_session_id: null,
      anti_social_check_status: 'none',
      anti_social_check_expires_at: null,
      referral_code: 'ABCD2345',
      referral_count: 0,
      referral_badge: null,
      average_rating: 0,
      rejection_reason: null,
      created_at: '2026-03-14T00:00:00Z',
      updated_at: '2026-03-14T00:00:00Z',
    }

    // RPC: create_company_and_assign_admin
    supabaseMock.setRpcResults([
      { data: [createdCompanyRow], error: null },
    ])

    // recordReferral flow:
    // 1. find referrer by referral_code → found
    // 2. insert referral record → success
    supabaseMock.setResults([
      { data: { id: REFERRER_COMPANY_ID }, error: null },  // companies.select.eq(referral_code)
      { data: null, error: null },                          // referrals.insert
    ])

    const { POST } = await import('@/app/api/companies/route')
    const request = createPostRequest('/api/companies', {
      name: 'テスト建設',
      address: '東京都',
      contactInfo: '03-0000-0000',
      referralCode: '  abcd2345  ', // with whitespace + lowercase
    })

    const response = await POST(request)
    expect(response.status).toBe(201)

    // Verify referral insert was called
    const insertCalls = supabaseMock.calls.filter(c => c.table === 'referrals' && c.method === 'insert')
    expect(insertCalls.length).toBe(1)
  })

  it('creates company normally when referralCode is invalid (no referrer found)', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)

    const createdCompanyRow = {
      id: 'cmp_NEWCOMPANY0000000002',
      name: 'テスト建設',
      address: '東京都',
      contact_info: '03-0000-0000',
      construction_license_number: null,
      strengths: null,
      specialties: null,
      logo_url: null,
      photo_urls: [],
      status: 'provisional',
      receiving_interest: 'if_timing',
      receiving_interest_set_at: '2026-03-14T00:00:00Z',
      identity_verification_status: 'none',
      stripe_identity_session_id: null,
      anti_social_check_status: 'none',
      anti_social_check_expires_at: null,
      referral_code: 'EFGH5678',
      referral_count: 0,
      referral_badge: null,
      average_rating: 0,
      rejection_reason: null,
      created_at: '2026-03-14T00:00:00Z',
      updated_at: '2026-03-14T00:00:00Z',
    }

    supabaseMock.setRpcResults([
      { data: [createdCompanyRow], error: null },
    ])

    // recordReferral: referrer not found
    supabaseMock.setResults([
      { data: null, error: { message: 'no rows' } },
    ])

    const { POST } = await import('@/app/api/companies/route')
    const request = createPostRequest('/api/companies', {
      name: 'テスト建設',
      address: '東京都',
      contactInfo: '03-0000-0000',
      referralCode: 'INVALID_CODE',
    })

    const response = await POST(request)
    // Company creation succeeds even with invalid referral code
    expect(response.status).toBe(201)
  })

  it('creates company without referralCode (no referral recorded)', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)

    const createdCompanyRow = {
      id: 'cmp_NEWCOMPANY0000000003',
      name: 'テスト建設',
      address: '東京都',
      contact_info: '03-0000-0000',
      construction_license_number: null,
      strengths: null,
      specialties: null,
      logo_url: null,
      photo_urls: [],
      status: 'provisional',
      receiving_interest: 'if_timing',
      receiving_interest_set_at: '2026-03-14T00:00:00Z',
      identity_verification_status: 'none',
      stripe_identity_session_id: null,
      anti_social_check_status: 'none',
      anti_social_check_expires_at: null,
      referral_code: 'IJKL9012',
      referral_count: 0,
      referral_badge: null,
      average_rating: 0,
      rejection_reason: null,
      created_at: '2026-03-14T00:00:00Z',
      updated_at: '2026-03-14T00:00:00Z',
    }

    supabaseMock.setRpcResults([
      { data: [createdCompanyRow], error: null },
    ])

    const { POST } = await import('@/app/api/companies/route')
    const request = createPostRequest('/api/companies', {
      name: 'テスト建設',
      address: '東京都',
      contactInfo: '03-0000-0000',
    })

    const response = await POST(request)
    expect(response.status).toBe(201)

    // No referral calls
    const referralCalls = supabaseMock.calls.filter(c => c.table === 'referrals')
    expect(referralCalls.length).toBe(0)
  })
})

describe('POST /api/admin/companies/[id]/approve — referral processing', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    mockGetCurrentAdmin.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it('increments referral count and updates badge on approval', async () => {
    mockGetCurrentAdmin.mockResolvedValue({ id: TEST_ADMIN_ID })

    supabaseMock.setResults([
      // Fetch company (approve route)
      { data: { id: REFERRED_COMPANY_ID, status: 'provisional', name: '紹介先企業' }, error: null },
      // Update company status
      { data: { id: REFERRED_COMPANY_ID, name: '紹介先企業', status: 'active' }, error: null },
      // LINE notification: fetch company users (approve route)
      { data: [{ id: TEST_USER_ID }], error: null },
      // processReferralOnApproval: find referral record
      { data: { referrer_company_id: REFERRER_COMPANY_ID }, error: null },
      // processReferralOnApproval: fetch referrer company status
      { data: { status: 'active', name: '紹介元企業' }, error: null },
      // processReferralOnApproval: fetch approved company name
      { data: { name: '紹介先企業' }, error: null },
      // createNotificationsForCompany: fetch users
      { data: [{ id: 'usr_SEED000000000000000010' }], error: null },
      // createNotificationsForCompany: insert notifications
      { data: null, error: null },
      // sendLineNotificationsForCompany: fetch users
      { data: [{ id: 'usr_SEED000000000000000010' }], error: null },
    ])

    // RPC: increment_referral_count
    supabaseMock.setRpcResults([
      { data: { referral_count: 3, referral_badge: 'bronze' }, error: null },
    ])

    const { POST } = await import('@/app/api/admin/companies/[id]/approve/route')
    const request = createPostRequest(`/api/admin/companies/${REFERRED_COMPANY_ID}/approve`)
    const response = await POST(request, { params: Promise.resolve({ id: REFERRED_COMPANY_ID }) })

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.company.status).toBe('active')

    // Verify RPC was called for referral count increment
    expect(supabaseMock.rpc).toHaveBeenCalledWith(
      'increment_referral_count',
      { p_company_id: REFERRER_COMPANY_ID },
    )
  })

  it('does not increment count when no referral exists', async () => {
    mockGetCurrentAdmin.mockResolvedValue({ id: TEST_ADMIN_ID })

    supabaseMock.setResults([
      // Fetch company
      { data: { id: TEST_COMPANY_ID, status: 'provisional', name: 'テスト企業' }, error: null },
      // Update company status
      { data: { id: TEST_COMPANY_ID, name: 'テスト企業', status: 'active' }, error: null },
      // LINE notification: fetch company users
      { data: [{ id: TEST_USER_ID }], error: null },
      // processReferralOnApproval: no referral found
      { data: null, error: { message: 'no rows' } },
    ])

    const { POST } = await import('@/app/api/admin/companies/[id]/approve/route')
    const request = createPostRequest(`/api/admin/companies/${TEST_COMPANY_ID}/approve`)
    const response = await POST(request, { params: Promise.resolve({ id: TEST_COMPANY_ID }) })

    expect(response.status).toBe(200)

    // No RPC call for referral count
    expect(supabaseMock.rpc).not.toHaveBeenCalled()
  })

  it('skips notification when referrer is suspended', async () => {
    mockGetCurrentAdmin.mockResolvedValue({ id: TEST_ADMIN_ID })

    supabaseMock.setResults([
      // Fetch company
      { data: { id: REFERRED_COMPANY_ID, status: 'provisional', name: '紹介先企業' }, error: null },
      // Update company status
      { data: { id: REFERRED_COMPANY_ID, name: '紹介先企業', status: 'active' }, error: null },
      // LINE notification: fetch company users (approve route)
      { data: [{ id: TEST_USER_ID }], error: null },
      // processReferralOnApproval: find referral
      { data: { referrer_company_id: REFERRER_COMPANY_ID }, error: null },
      // processReferralOnApproval: referrer is suspended
      { data: { status: 'suspended', name: '停止企業' }, error: null },
      // processReferralOnApproval: fetch approved company name
      { data: { name: '紹介先企業' }, error: null },
    ])

    supabaseMock.setRpcResults([
      { data: { referral_count: 5, referral_badge: 'bronze' }, error: null },
    ])

    const { POST } = await import('@/app/api/admin/companies/[id]/approve/route')
    const request = createPostRequest(`/api/admin/companies/${REFERRED_COMPANY_ID}/approve`)
    const response = await POST(request, { params: Promise.resolve({ id: REFERRED_COMPANY_ID }) })

    expect(response.status).toBe(200)

    // RPC was called (count still updated)
    expect(supabaseMock.rpc).toHaveBeenCalledWith(
      'increment_referral_count',
      { p_company_id: REFERRER_COMPANY_ID },
    )
  })
})

describe('GET /api/companies/[id]/referrals — referral list', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it('returns referral list for admin', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    supabaseMock.setResults([
      // requireCompanyAdminFromDb: fetch user
      { data: { id: TEST_USER_ID, company_id: TEST_COMPANY_ID, role: 'admin' }, error: null },
      // getReferralList: fetch referrals with joined company data
      {
        data: [
          {
            id: 'rfrl_TEST000000000000000001',
            referred_company_id: REFERRED_COMPANY_ID,
            created_at: '2026-03-14T00:00:00Z',
            companies: {
              id: REFERRED_COMPANY_ID,
              name: '紹介先企業A',
              status: 'active',
              created_at: '2026-03-13T00:00:00Z',
            },
          },
        ],
        error: null,
      },
    ])

    const { GET } = await import('@/app/api/companies/[id]/referrals/route')
    const request = createGetRequest(`/api/companies/${TEST_COMPANY_ID}/referrals`)
    const response = await GET(request, { params: Promise.resolve({ id: TEST_COMPANY_ID }) })

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.referrals).toHaveLength(1)
    expect(data.referrals[0].referredCompanyName).toBe('紹介先企業A')
    expect(data.referrals[0].referredCompanyStatus).toBe('active')
  })

  it('returns 401 for unauthenticated user', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/companies/[id]/referrals/route')
    const request = createGetRequest(`/api/companies/${TEST_COMPANY_ID}/referrals`)
    const response = await GET(request, { params: Promise.resolve({ id: TEST_COMPANY_ID }) })

    expect(response.status).toBe(401)
  })

  it('returns 403 for non-admin member', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)

    supabaseMock.setResults([
      // requireCompanyAdminFromDb: user is member, not admin
      { data: { id: TEST_USER_ID, company_id: TEST_COMPANY_ID, role: 'member' }, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/referrals/route')
    const request = createGetRequest(`/api/companies/${TEST_COMPANY_ID}/referrals`)
    const response = await GET(request, { params: Promise.resolve({ id: TEST_COMPANY_ID }) })

    expect(response.status).toBe(403)
  })

  it('returns 403 for admin of different company', async () => {
    mockGetCurrentUser.mockResolvedValue(otherCompanyAdmin)

    supabaseMock.setResults([
      // requireCompanyAdminFromDb: different company
      { data: { id: 'usr_SEED000000000000000099', company_id: 'cmp_SEED000000000000000099', role: 'admin' }, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/referrals/route')
    const request = createGetRequest(`/api/companies/${TEST_COMPANY_ID}/referrals`)
    const response = await GET(request, { params: Promise.resolve({ id: TEST_COMPANY_ID }) })

    expect(response.status).toBe(403)
  })

  it('returns empty list when no referrals exist', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    supabaseMock.setResults([
      // requireCompanyAdminFromDb
      { data: { id: TEST_USER_ID, company_id: TEST_COMPANY_ID, role: 'admin' }, error: null },
      // getReferralList: no referrals
      { data: [], error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/referrals/route')
    const request = createGetRequest(`/api/companies/${TEST_COMPANY_ID}/referrals`)
    const response = await GET(request, { params: Promise.resolve({ id: TEST_COMPANY_ID }) })

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.referrals).toHaveLength(0)
  })
})
