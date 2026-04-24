/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock ---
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
const mockLinkSignupAttribution = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc: supabaseMock.rpc,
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

const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: null as string | null,
  line_user_id: 'U_test',
  role: 'member' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

function createPostRequest(body: object) {
  return new NextRequest('http://localhost:3000/api/companies/join', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: 'attribution_id=session-key-1',
    },
    body: JSON.stringify(body),
  })
}

describe('POST /api/companies/join', () => {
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

  it('joins company successfully with invite code', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      {
        data: [{ company_id: TEST_COMPANY_ID, company_name: 'テスト建設' }],
        error: null,
      },
    ])
    mockLinkSignupAttribution.mockResolvedValue({
      status: 'linked',
      linkedAttributionId: 'attr_1',
      shouldClearCookie: true,
      errorForLog: null,
    })

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: 'ABCD1234' }))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.companyId).toBe(TEST_COMPANY_ID)
    expect(data.companyName).toBe('テスト建設')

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

  it('clears attribution cookie when helper returns noop after successful join', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      {
        data: [{ company_id: TEST_COMPANY_ID, company_name: 'テスト建設' }],
        error: null,
      },
    ])
    mockLinkSignupAttribution.mockResolvedValue({
      status: 'noop',
      linkedAttributionId: null,
      shouldClearCookie: true,
      errorForLog: null,
    })

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: 'ABCD1234' }))

    expect(response.status).toBe(200)
    const cookies = response.headers.getSetCookie()
    const attributionCookie = cookies.find((c: string) =>
      c.startsWith('attribution_id=')
    )
    expect(attributionCookie).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT')
  })

  it('logs and keeps attribution cookie when helper returns error after successful join', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      {
        data: [{ company_id: TEST_COMPANY_ID, company_name: 'テスト建設' }],
        error: null,
      },
    ])
    const logError = { message: 'attribution insert failed' }
    mockLinkSignupAttribution.mockResolvedValue({
      status: 'error',
      linkedAttributionId: null,
      shouldClearCookie: false,
      errorForLog: logError,
    })
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: 'ABCD1234' }))

    expect(response.status).toBe(200)
    const cookies = response.headers.getSetCookie()
    expect(cookies.find((c: string) => c.startsWith('attribution_id='))).toBeUndefined()
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Signup attribution link failed after company join',
      expect.objectContaining({
        userId: TEST_USER_ID,
        companyId: TEST_COMPANY_ID,
        error: logError,
      })
    )
  })

  it('keeps company join successful when attribution helper throws unexpectedly', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      {
        data: [{ company_id: TEST_COMPANY_ID, company_name: 'テスト建設' }],
        error: null,
      },
    ])
    const thrownError = new Error('helper crashed')
    mockLinkSignupAttribution.mockRejectedValue(thrownError)
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: 'ABCD1234' }))

    expect(response.status).toBe(200)
    const cookies = response.headers.getSetCookie()
    expect(cookies.find((c: string) => c.startsWith('enjine_session='))).toBeDefined()
    expect(cookies.find((c: string) => c.startsWith('attribution_id='))).toBeUndefined()
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Signup attribution link failed after company join',
      expect.objectContaining({
        userId: TEST_USER_ID,
        companyId: TEST_COMPANY_ID,
        error: thrownError,
      })
    )
  })

  it('normalizes invite code (lowercase + spaces)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      {
        data: [{ company_id: TEST_COMPANY_ID, company_name: 'テスト建設' }],
        error: null,
      },
    ])

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: '  abcd1234  ' }))

    expect(response.status).toBe(200)
    // Verify RPC was called with normalized code
    expect(supabaseMock.rpc).toHaveBeenCalledWith(
      'join_company_by_invite_code',
      expect.objectContaining({ p_invite_code: 'ABCD1234' })
    )
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: 'ABCD1234' }))

    expect(response.status).toBe(401)
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: 'ABCD1234' }))

    expect(response.status).toBe(403)
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })

  it('returns 409 when RPC detects user already in company (JWT stale ok)', async () => {
    // JWT may have stale company_id — RPC is authoritative
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: TEST_COMPANY_ID, // stale JWT
    })
    supabaseMock.setRpcResults([
      { data: null, error: { message: 'USER_ALREADY_IN_COMPANY' } },
    ])

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: 'ABCD1234' }))

    expect(response.status).toBe(409)
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })

  it('returns 400 for missing invite code', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({}))

    expect(response.status).toBe(400)
  })

  it('returns 400 for empty invite code', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: '   ' }))

    expect(response.status).toBe(400)
  })

  it('returns 404 for invalid invite code', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      { data: null, error: { message: 'INVALID_INVITE_CODE' } },
    ])

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: 'NOTEXIST' }))

    expect(response.status).toBe(404)
    expect(response.headers.getSetCookie().find((c: string) => c.startsWith('attribution_id='))).toBeUndefined()
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })

  it('returns 409 when RPC detects user already in company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setRpcResults([
      { data: null, error: { message: 'USER_ALREADY_IN_COMPANY' } },
    ])

    const { POST } = await import('@/app/api/companies/join/route')
    const response = await POST(createPostRequest({ inviteCode: 'ABCD1234' }))

    expect(response.status).toBe(409)
    expect(response.headers.getSetCookie().find((c: string) => c.startsWith('attribution_id='))).toBeUndefined()
    expect(mockLinkSignupAttribution).not.toHaveBeenCalled()
  })
})
