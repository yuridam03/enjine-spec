/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock ---
function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown; count?: number | null }[] = []
  let resultIndex = 0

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

  return {
    from,
    calls,
    setResults(r: { data: unknown; error: unknown; count?: number | null }[]) {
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
  JWT_COOKIE_NAME: 'enjine_session',
  cookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 604800,
  },
}))

const mockLogger = {
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
}
vi.mock('@/lib/monitoring', () => ({
  logger: mockLogger,
}))

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000002'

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

const mockCompanyRow = {
  id: TEST_COMPANY_ID,
  name: 'テスト建設株式会社',
  address: '東京都渋谷区1-2-3',
  contact_info: '03-1234-5678',
  construction_license_number: '東京都知事許可第12345号',
  strengths: '木造建築に強み',
  specialties: 'リフォーム',
  logo_url: null,
  photo_urls: [],
  status: 'provisional',
  receiving_interest: 'urgent',
  receiving_interest_set_at: '2026-03-13T00:00:00Z',
  identity_verification_status: 'none',
  stripe_identity_session_id: null,
  anti_social_check_status: 'none',
  anti_social_check_expires_at: null,
  referral_code: 'ABCD2345',
  referral_count: 0,
  referral_badge: null,
  average_rating: 0,
  rejection_reason: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

// --- Helpers ---
function createPatchRequest(id: string, body: object) {
  return new NextRequest(
    `http://localhost:3000/api/companies/${id}/receiving-interest`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  )
}

function createCronRequest(cronSecret?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (cronSecret) {
    headers['authorization'] = `Bearer ${cronSecret}`
  }
  return new NextRequest(
    'http://localhost:3000/api/cron/receiving-interest-decay',
    {
      method: 'POST',
      headers,
    }
  )
}

// ========================================
// PATCH /api/companies/[id]/receiving-interest
// ========================================
describe('PATCH /api/companies/[id]/receiving-interest', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('sets receiving interest to urgent', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    const updatedRow = {
      ...mockCompanyRow,
      receiving_interest: 'urgent',
      receiving_interest_set_at: '2026-03-13T12:00:00Z',
    }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { receivingInterest: 'urgent' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.company.receivingInterest).toBe('urgent')
    expect(data.company.receivingInterestSetAt).toBe('2026-03-13T12:00:00Z')
  })

  it('sets receiving interest to soon', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    const updatedRow = {
      ...mockCompanyRow,
      receiving_interest: 'soon',
      receiving_interest_set_at: '2026-03-13T12:00:00Z',
    }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { receivingInterest: 'soon' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.company.receivingInterest).toBe('soon')
  })

  it('sets receiving interest to if_timing', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    const updatedRow = {
      ...mockCompanyRow,
      receiving_interest: 'if_timing',
      receiving_interest_set_at: '2026-03-13T12:00:00Z',
    }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { receivingInterest: 'if_timing' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.company.receivingInterest).toBe('if_timing')
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { receivingInterest: 'urgent' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...adminUser,
      phone_verified: false,
    })

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { receivingInterest: 'urgent' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Phone verification required')
  })

  it('returns 403 for other company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      createPatchRequest(OTHER_COMPANY_ID, { receivingInterest: 'urgent' }),
      { params: Promise.resolve({ id: OTHER_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toBe('Forbidden')
  })

  it('returns 403 for member role', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { receivingInterest: 'urgent' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Admin role required')
  })

  it('returns 400 for invalid receivingInterest value', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { receivingInterest: 'invalid' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('receivingInterest must be one of')
  })

  it('returns 400 for invalid JSON body', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      new NextRequest(
        `http://localhost:3000/api/companies/${TEST_COMPANY_ID}/receiving-interest`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: 'not-json',
        }
      ),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toBe('Invalid JSON')
  })

  it('returns 500 on DB error', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'DB connection failed' } },
    ])

    const { PATCH } = await import(
      '@/app/api/companies/[id]/receiving-interest/route'
    )
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { receivingInterest: 'urgent' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(500)
  })
})

// ========================================
// POST /api/cron/receiving-interest-decay
// ========================================
describe('POST /api/cron/receiving-interest-decay', () => {
  const CRON_SECRET = 'test-cron-secret-value'

  beforeEach(() => {
    vi.stubEnv('CRON_SECRET', CRON_SECRET)
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('decays expired urgent and soon interests', async () => {
    // urgent decay result (3 rows), then soon decay result (2 rows)
    supabaseMock.setResults([
      { data: [{ id: '1' }, { id: '2' }, { id: '3' }], error: null },
      { data: [{ id: '4' }, { id: '5' }], error: null },
    ])

    const { POST } = await import(
      '@/app/api/cron/receiving-interest-decay/route'
    )
    const response = await POST(createCronRequest(CRON_SECRET))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.updated).toBe(5)
    expect(data.details.urgent).toBe(3)
    expect(data.details.soon).toBe(2)
  })

  it('returns 200 with 0 updated when no expired interests', async () => {
    supabaseMock.setResults([
      { data: [], error: null },
      { data: [], error: null },
    ])

    const { POST } = await import(
      '@/app/api/cron/receiving-interest-decay/route'
    )
    const response = await POST(createCronRequest(CRON_SECRET))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.updated).toBe(0)
    expect(data.details.urgent).toBe(0)
    expect(data.details.soon).toBe(0)
  })

  it('returns 401 without CRON_SECRET', async () => {
    const { POST } = await import(
      '@/app/api/cron/receiving-interest-decay/route'
    )
    const response = await POST(createCronRequest())

    expect(response.status).toBe(401)
  })

  it('returns 401 with wrong CRON_SECRET', async () => {
    const { POST } = await import(
      '@/app/api/cron/receiving-interest-decay/route'
    )
    const response = await POST(createCronRequest('wrong-secret'))

    expect(response.status).toBe(401)
  })

  it('handles partial DB errors gracefully', async () => {
    // urgent succeeds (2 rows), soon fails
    supabaseMock.setResults([
      { data: [{ id: '1' }, { id: '2' }], error: null },
      { data: null, error: { message: 'DB error' } },
    ])

    const { POST } = await import(
      '@/app/api/cron/receiving-interest-decay/route'
    )
    const response = await POST(createCronRequest(CRON_SECRET))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.updated).toBe(2)
    expect(data.details.urgent).toBe(2)
    expect(data.details.soon).toBe(0)
  })
})
