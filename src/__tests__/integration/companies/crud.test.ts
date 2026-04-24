/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock with RPC support ---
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
    'gt',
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
const mockLinkSignupAttribution = vi.fn()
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

vi.mock('@/lib/attribution/registration-link', () => ({
  linkSignupAttribution: (...args: unknown[]) => mockLinkSignupAttribution(...args),
}))

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000002'

const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: null as string | null,
  line_user_id: 'U_test',
  role: 'member' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const adminUser = {
  ...authenticatedUser,
  company_id: TEST_COMPANY_ID,
  role: 'admin' as const,
}

const memberUser = {
  ...authenticatedUser,
  company_id: TEST_COMPANY_ID,
  role: 'member' as const,
}

const mockCompanyRow = {
  id: TEST_COMPANY_ID,
  name: 'テスト建設株式会社',
  address: '東京都渋谷区1-2-3',
  contact_info: '03-1234-5678',
  postal_code: '1500001',
  prefecture: '東京都',
  city: '渋谷区',
  street_address: '1-2-3',
  building: null,
  contact_phone: '03-1234-5678',
  contact_email: null,
  contact_person: null,
  contact_notes: null,
  construction_license_number: '東京都知事許可第12345号',
  website_url: null,
  instagram_url: null,
  x_url: null,
  facebook_url: null,
  capital_amount: null,
  founded_year: null,
  employee_count: null,
  service_area_prefectures: [],
  business_category_large_codes: [],
  business_category_small_codes: [],
  profile_base_hash: 'company-base-hash',
  strengths: '木造建築に強み',
  specialties: 'リフォーム',
  logo_url: null,
  photo_urls: [],
  status: 'provisional',
  receiving_interest: 'if_timing',
  receiving_interest_set_at: '2026-03-13T00:00:00Z',
  identity_verification_status: 'none',
  stripe_identity_session_id: null,
  anti_social_check_status: 'none',
  anti_social_check_expires_at: null,
  invoice_registration_number: null,
  last_invoice_seq: 0,
  referral_code: 'ABCD2345',
  referral_count: 0,
  referral_badge: null,
  average_rating: 0,
  rejection_reason: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

const validCreateBody = {
  name: 'テスト建設株式会社',
  address: '東京都渋谷区1-2-3',
  contactInfo: '03-1234-5678',
}

// --- Helpers ---
function createPostRequest(body: object) {
  return new NextRequest('http://localhost:3000/api/companies', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: 'attribution_id=session-key-1',
    },
    body: JSON.stringify(body),
  })
}

function createGetRequest(id: string) {
  return new NextRequest(`http://localhost:3000/api/companies/${id}`, {
    method: 'GET',
  })
}

function createPatchRequest(id: string, body: object) {
  return new NextRequest(`http://localhost:3000/api/companies/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function queueCompanyPatchReadResults(companyRow = mockCompanyRow) {
  supabaseMock.setResults([
    { data: companyRow, error: null },
    { data: null, error: null },
    { data: null, error: null },
  ])
}

// --- Tests ---
describe('POST /api/companies', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    mockGetCurrentUser.mockReset()
    mockLinkSignupAttribution.mockReset()
    mockLinkSignupAttribution.mockResolvedValue({
      status: 'noop',
      linkedAttributionId: null,
      shouldClearCookie: false,
      errorForLog: null,
    })
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('creates company successfully with referral code', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      { data: [mockCompanyRow], error: null },
    ])
    mockLinkSignupAttribution.mockResolvedValue({
      status: 'linked',
      linkedAttributionId: 'attr_1',
      shouldClearCookie: true,
      errorForLog: null,
    })

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(201)
    const data = await response.json()
    expect(data.company).toBeDefined()
    expect(data.company.name).toBe('テスト建設株式会社')
    expect(data.company.status).toBe('provisional')
    expect(data.company.referralCode).toBe('ABCD2345')

    // JWT cookie should be set
    const cookies = response.headers.getSetCookie()
    const sessionCookie = cookies.find((c: string) =>
      c.startsWith('enjine_session=')
    )
    const attributionCookie = cookies.find((c: string) =>
      c.startsWith('attribution_id=')
    )
    expect(sessionCookie).toBeDefined()
    expect(attributionCookie).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT')
    expect(mockLinkSignupAttribution).toHaveBeenCalledWith({
      cookieStore: expect.objectContaining({
        get: expect.any(Function),
      }),
      userId: TEST_USER_ID,
    })
  })

  it('clears attribution cookie even when helper returns noop after successful company creation', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      { data: [mockCompanyRow], error: null },
    ])
    mockLinkSignupAttribution.mockResolvedValue({
      status: 'noop',
      linkedAttributionId: null,
      shouldClearCookie: true,
      errorForLog: null,
    })

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(201)
    const cookies = response.headers.getSetCookie()
    const attributionCookie = cookies.find((c: string) =>
      c.startsWith('attribution_id=')
    )
    expect(attributionCookie).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT')
  })

  it('logs and keeps attribution cookie when helper returns error after successful company creation', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      { data: [mockCompanyRow], error: null },
    ])
    const logError = { message: 'attribution lookup failed' }
    mockLinkSignupAttribution.mockResolvedValue({
      status: 'error',
      linkedAttributionId: null,
      shouldClearCookie: false,
      errorForLog: logError,
    })
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(201)
    const cookies = response.headers.getSetCookie()
    expect(cookies.find((c: string) => c.startsWith('attribution_id='))).toBeUndefined()
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Signup attribution link failed after company creation',
      expect.objectContaining({
        userId: TEST_USER_ID,
        companyId: TEST_COMPANY_ID,
        error: logError,
      })
    )
  })

  it('keeps company creation successful when attribution helper throws unexpectedly', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      { data: [mockCompanyRow], error: null },
    ])
    const thrownError = new Error('helper crashed')
    mockLinkSignupAttribution.mockRejectedValue(thrownError)
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(201)
    const cookies = response.headers.getSetCookie()
    expect(cookies.find((c: string) => c.startsWith('enjine_session='))).toBeDefined()
    expect(cookies.find((c: string) => c.startsWith('attribution_id='))).toBeUndefined()
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Signup attribution link failed after company creation',
      expect.objectContaining({
        userId: TEST_USER_ID,
        companyId: TEST_COMPANY_ID,
        error: thrownError,
      })
    )
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(401)
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Phone verification required')
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })

  it('returns 409 when already belongs to a company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(409)
    const data = await response.json()
    expect(data.error).toContain('Already belongs to a company')
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })

  it('returns 400 for validation error (missing name)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(
      createPostRequest({ address: '東京都', contactInfo: '03-1234' })
    )

    expect(response.status).toBe(400)
  })

  it('returns 400 for validation error (name too long)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(
      createPostRequest({ ...validCreateBody, name: 'あ'.repeat(201) })
    )

    expect(response.status).toBe(400)
  })

  it('returns 409 when RPC returns "already belongs to a company"', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      { data: null, error: { message: 'User already belongs to a company' } },
    ])

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(409)
    const data = await response.json()
    expect(data.error).toContain('Already belongs to a company')
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })

  it('returns 500 when RPC fails with non-unique error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      { data: null, error: { message: 'some DB error' } },
    ])

    const { POST } = await import('@/app/api/companies/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(500)
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })
})

describe('GET /api/companies/[id]', () => {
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

  it('returns all fields for own company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: mockCompanyRow, error: null },
      { data: null, error: null },
      { data: null, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/route')
    const response = await GET(createGetRequest(TEST_COMPANY_ID), {
      params: Promise.resolve({ id: TEST_COMPANY_ID }),
    })

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.company.contactInfo).toBe('電話: 03-1234-5678')
    expect(data.company.referralCode).toBe('ABCD2345')
    expect(data.company.constructionLicenseNumber).toBe('東京都知事許可第12345号')
    expect(data.company.rejectionReason).toBeNull()
    expect(data.company.updatedAt).toBeDefined()
    expect(data.profileRevisionSummary).toBeNull()
  })

  it('returns public fields only for other active company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    const otherActiveCompany = {
      ...mockCompanyRow,
      id: OTHER_COMPANY_ID,
      status: 'active',
    }
    supabaseMock.setResults([
      { data: otherActiveCompany, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/route')
    const response = await GET(createGetRequest(OTHER_COMPANY_ID), {
      params: Promise.resolve({ id: OTHER_COMPANY_ID }),
    })

    expect(response.status).toBe(200)
    const data = await response.json()
    // Public fields present
    expect(data.company.name).toBe('テスト建設株式会社')
    expect(data.company.address).toBe('東京都渋谷区1-2-3')
    // Private fields absent
    expect(data.company.contactInfo).toBeUndefined()
    expect(data.company.referralCode).toBeUndefined()
    expect(data.company.referralCount).toBeUndefined()
    expect(data.company.constructionLicenseNumber).toBeUndefined()
    expect(data.company.rejectionReason).toBeUndefined()
    expect(data.company.updatedAt).toBeUndefined()
    expect(data.company.antiSocialCheckExpiresAt).toBeUndefined()
  })

  it('returns 404 for other provisional company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    const otherProvisionalCompany = {
      ...mockCompanyRow,
      id: OTHER_COMPANY_ID,
      status: 'provisional',
    }
    supabaseMock.setResults([
      { data: otherProvisionalCompany, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/route')
    const response = await GET(createGetRequest(OTHER_COMPANY_ID), {
      params: Promise.resolve({ id: OTHER_COMPANY_ID }),
    })

    expect(response.status).toBe(404)
  })

  it('returns 404 for non-existent company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } },
    ])

    const { GET } = await import('@/app/api/companies/[id]/route')
    const response = await GET(
      createGetRequest('cmp_TEST000000000000000099'),
      { params: Promise.resolve({ id: 'cmp_TEST000000000000000099' }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/companies/[id]/route')
    const response = await GET(createGetRequest(TEST_COMPANY_ID), {
      params: Promise.resolve({ id: TEST_COMPANY_ID }),
    })

    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...adminUser,
      phone_verified: false,
    })

    const { GET } = await import('@/app/api/companies/[id]/route')
    const response = await GET(createGetRequest(TEST_COMPANY_ID), {
      params: Promise.resolve({ id: TEST_COMPANY_ID }),
    })

    expect(response.status).toBe(403)
  })
})

describe('PATCH /api/companies/[id]', () => {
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

  it('updates provisional company directly as admin', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    const updatedRow = { ...mockCompanyRow, name: '新しい名前' }
    queueCompanyPatchReadResults()
    supabaseMock.setResults([
      { data: mockCompanyRow, error: null },
      { data: null, error: null },
      { data: null, error: null },
      { data: updatedRow, error: null },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { name: '新しい名前' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.company.name).toBe('新しい名前')
    expect(data.submissionResult).toBe('direct_update')
    expect(
      supabaseMock.calls.some(
        (call) =>
          call.table === 'company_profile_revisions' &&
          ['insert', 'update', 'delete'].includes(call.method),
      )
    ).toBe(false)
  })

  it('maps invoiceRegistrationNumber to invoice_registration_number on update', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    const updatedRow = {
      ...mockCompanyRow,
      invoice_registration_number: 'T1234567890123',
    }
    supabaseMock.setResults([
      { data: mockCompanyRow, error: null },
      { data: null, error: null },
      { data: null, error: null },
      { data: updatedRow, error: null },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, {
        invoiceRegistrationNumber: 'T1234567890123',
      }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const updateCall = supabaseMock.calls.find(
      (call) => call.table === 'companies' && call.method === 'update'
    )
    expect(updateCall?.args[0]).toMatchObject({
      invoice_registration_number: 'T1234567890123',
    })

    const data = await response.json()
    expect(data.company.invoiceRegistrationNumber).toBe('T1234567890123')
  })

  it('returns 403 for member role', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)

    const { PATCH } = await import('@/app/api/companies/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { name: '新しい名前' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Admin role required')
  })

  it('returns 403 for other company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const { PATCH } = await import('@/app/api/companies/[id]/route')
    const response = await PATCH(
      createPatchRequest(OTHER_COMPANY_ID, { name: '新しい名前' }),
      { params: Promise.resolve({ id: OTHER_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toBe('Forbidden')
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { PATCH } = await import('@/app/api/companies/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { name: '新しい名前' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...adminUser,
      phone_verified: false,
    })

    const { PATCH } = await import('@/app/api/companies/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, { name: '新しい名前' }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 400 for empty update body', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const { PATCH } = await import('@/app/api/companies/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, {}),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(400)
  })

  it('silently ignores disallowed fields (status, referralCode)', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    const updatedRow = { ...mockCompanyRow, name: '新しい名前' }
    supabaseMock.setResults([
      { data: mockCompanyRow, error: null },
      { data: null, error: null },
      { data: null, error: null },
      { data: updatedRow, error: null },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, {
        name: '新しい名前',
        status: 'active',
        referralCode: 'HACK1234',
      }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.company.name).toBe('新しい名前')
    // status should still be provisional (from DB mock, not changed by request)
    expect(data.company.status).toBe('provisional')
  })

  it('creates a pending revision for active companies without mutating the approved company row', async () => {
    const activeCompanyRow = {
      ...mockCompanyRow,
      status: 'active',
      profile_base_hash: 'approved-hash-v1',
    }
    mockGetCurrentUser.mockResolvedValue({
      ...adminUser,
      company_id: activeCompanyRow.id,
    })
    const insertedRevision = {
      id: 'cpr_TEST000000000000000001',
      company_id: activeCompanyRow.id,
      requested_by_user_id: adminUser.user_id,
      status: 'pending_review',
      changed_fields: ['name'],
      diff_json: [
        {
          field: 'name',
          label: '企業名',
          oldValue: 'テスト建設株式会社',
          newValue: '再審査中の企業名',
        },
      ],
      proposed_profile_json: {
        name: '再審査中の企業名',
        address: activeCompanyRow.address,
        postalCode: activeCompanyRow.postal_code,
        prefecture: activeCompanyRow.prefecture,
        city: activeCompanyRow.city,
        streetAddress: activeCompanyRow.street_address,
        building: activeCompanyRow.building,
        contactInfo: '電話: 03-1234-5678',
        contactPhone: activeCompanyRow.contact_phone,
        contactEmail: activeCompanyRow.contact_email,
        contactPerson: activeCompanyRow.contact_person,
        contactNotes: activeCompanyRow.contact_notes,
        constructionLicenseNumber: activeCompanyRow.construction_license_number,
        invoiceRegistrationNumber: activeCompanyRow.invoice_registration_number,
        websiteUrl: activeCompanyRow.website_url ?? null,
        instagramUrl: activeCompanyRow.instagram_url ?? null,
        xUrl: activeCompanyRow.x_url ?? null,
        facebookUrl: activeCompanyRow.facebook_url ?? null,
        capitalAmount: activeCompanyRow.capital_amount ?? null,
        foundedYear: activeCompanyRow.founded_year ?? null,
        employeeCount: activeCompanyRow.employee_count ?? null,
        serviceAreaPrefectures: activeCompanyRow.service_area_prefectures,
        businessCategoryLargeCodes: activeCompanyRow.business_category_large_codes,
        businessCategorySmallCodes: activeCompanyRow.business_category_small_codes,
        specialties: activeCompanyRow.specialties,
        strengths: activeCompanyRow.strengths,
      },
      revision_version: 1,
      overlay_dismissed_at: null,
      editable_snapshot_version: 'revision:cpr_TEST000000000000000001:1',
      profile_base_hash: 'approved-hash-v1',
      reviewed_by_admin_id: null,
      reviewed_at: null,
      rejection_reason: null,
      created_at: '2026-04-07T15:00:00Z',
      updated_at: '2026-04-07T15:00:00Z',
    }
    supabaseMock.setResults([
      { data: activeCompanyRow, error: null },
      { data: null, error: null },
      { data: null, error: null },
      { data: insertedRevision, error: null },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_COMPANY_ID, {
        name: '再審査中の企業名',
        editableSnapshotVersion: 'company:approved-hash-v1',
      }),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.company.name).toBe(activeCompanyRow.name)
    expect(data.submissionResult).toBe('pending_created')
    expect(data.profileRevisionSummary).toMatchObject({
      id: insertedRevision.id,
      status: 'pending_review',
      changedFields: ['name'],
    })

    const revisionInsertCall = supabaseMock.calls.find(
      (call) => call.table === 'company_profile_revisions' && call.method === 'insert',
    )
    expect(revisionInsertCall?.args[0]).toMatchObject({
      company_id: activeCompanyRow.id,
      status: 'pending_review',
      changed_fields: ['name'],
      profile_base_hash: 'approved-hash-v1',
    })
    expect(
      supabaseMock.calls.some(
        (call) => call.table === 'companies' && call.method === 'update',
      ),
    ).toBe(false)
  })
})
