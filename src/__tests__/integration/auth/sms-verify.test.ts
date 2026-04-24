/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { hashVerificationCode } from '@/lib/auth/phone'

// Reuse the same fluent chain mock pattern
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
    'select',
    'insert',
    'update',
    'delete',
    'eq',
    'neq',
    'is',
    'gt',
    'limit',
    'order'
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
    }
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: supabaseMock.from })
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
    maxAge: 604800
  }
}))

vi.mock('@/lib/auth/jwt', () => ({
  signJWT: vi.fn().mockResolvedValue('mock-jwt-token'),
  JWT_COOKIE_NAME: 'enjine_session',
  cookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 604800
  }
}))

describe('SMS Verify API', () => {
  const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long!'
  const TEST_USER_ID = 'usr_SEED000000000000000001'
  const TEST_PHONE = '+819012345678'
  const TEST_CODE = '123456'
  const TEST_CODE_HASH = hashVerificationCode(TEST_CODE)

  const authenticatedUser = {
    user_id: TEST_USER_ID,
    phone_verified: false,
    phone_verified_at: null,
    company_id: null,
    line_user_id: 'U_test',
    role: 'member'
  }

  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', TEST_JWT_SECRET)
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  function createRequest(body: object) {
    return new Request('http://localhost:3000/api/auth/sms/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': `10.0.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`
      },
      body: JSON.stringify(body)
    })
  }

  it('should verify code successfully and re-issue JWT', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const futureExpiry = new Date(Date.now() + 300000).toISOString()

    supabaseMock.setResults([
      // 1. Get user phone_number
      { data: { phone_number: TEST_PHONE }, error: null },
      // 2. Find valid code
      {
        data: {
          id: 'code-id',
          code: TEST_CODE_HASH,
          expires_at: futureExpiry,
          verified: false
        },
        error: null
      },
      // 3. Mark code as verified
      { data: null, error: null },
      // 4. Update user phone_verified
      { data: null, error: null }
    ])

    const { POST } = await import('@/app/api/auth/sms/verify/route')
    const response = await POST(createRequest({ code: TEST_CODE }))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.success).toBe(true)

    // JWT cookie should be set
    const cookies = response.headers.getSetCookie()
    const sessionCookie = cookies.find((c: string) => c.startsWith('enjine_session='))
    expect(sessionCookie).toBeDefined()
  })

  it('should return 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/auth/sms/verify/route')
    const response = await POST(createRequest({ code: TEST_CODE }))

    expect(response.status).toBe(401)
  })

  it('should return 400 for invalid code format (non-6-digit)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/auth/sms/verify/route')

    // Too short
    const r1 = await POST(createRequest({ code: '12345' }))
    expect(r1.status).toBe(400)
    const d1 = await r1.json()
    expect(d1.error).toContain('Invalid code format')

    // Non-numeric
    const r2 = await POST(createRequest({ code: 'abcdef' }))
    expect(r2.status).toBe(400)

    // Too long
    const r3 = await POST(createRequest({ code: '1234567' }))
    expect(r3.status).toBe(400)
  })

  it('should return 400 when phone_number is not set', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // Get user: phone_number is null
      { data: { phone_number: null }, error: null }
    ])

    const { POST } = await import('@/app/api/auth/sms/verify/route')
    const response = await POST(createRequest({ code: TEST_CODE }))

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Phone number not set')
  })

  it('should return 400 for wrong verification code', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const futureExpiry = new Date(Date.now() + 300000).toISOString()

    supabaseMock.setResults([
      // Get user phone_number
      { data: { phone_number: TEST_PHONE }, error: null },
      // Find valid code (hash won't match wrong input)
      {
        data: {
          id: 'code-id',
          code: TEST_CODE_HASH,
          expires_at: futureExpiry,
          verified: false
        },
        error: null
      }
    ])

    const { POST } = await import('@/app/api/auth/sms/verify/route')
    const response = await POST(createRequest({ code: '999999' }))

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Invalid verification code')
  })

  it('should accept a plaintext verification code record in E2E mode', async () => {
    vi.stubEnv('E2E_TEST', 'true')
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const futureExpiry = new Date(Date.now() + 300000).toISOString()

    supabaseMock.setResults([
      { data: { phone_number: TEST_PHONE }, error: null },
      {
        data: {
          id: 'code-id',
          code: TEST_CODE,
          expires_at: futureExpiry,
          verified: false
        },
        error: null
      },
      { data: null, error: null },
      { data: null, error: null }
    ])

    const { POST } = await import('@/app/api/auth/sms/verify/route')
    const response = await POST(createRequest({ code: TEST_CODE }))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.success).toBe(true)
  })

  it('should accept any 6-digit code in bypass mode', async () => {
    vi.stubEnv('SMS_VERIFICATION_BYPASS', 'true')
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const futureExpiry = new Date(Date.now() + 300000).toISOString()

    supabaseMock.setResults([
      { data: { phone_number: TEST_PHONE }, error: null },
      {
        data: {
          id: 'code-id',
          code: '000000',
          expires_at: futureExpiry,
          verified: false
        },
        error: null
      },
      { data: null, error: null },
      { data: null, error: null }
    ])

    const { POST } = await import('@/app/api/auth/sms/verify/route')
    const response = await POST(createRequest({ code: '999999' }))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.success).toBe(true)
  })

  it('should reject a plaintext verification code record outside E2E mode', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const futureExpiry = new Date(Date.now() + 300000).toISOString()

    supabaseMock.setResults([
      { data: { phone_number: TEST_PHONE }, error: null },
      {
        data: {
          id: 'code-id',
          code: TEST_CODE,
          expires_at: futureExpiry,
          verified: false
        },
        error: null
      }
    ])

    const { POST } = await import('@/app/api/auth/sms/verify/route')
    const response = await POST(createRequest({ code: TEST_CODE }))

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Invalid verification code')
  })

  it('should return 400 when no valid code exists (expired)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    supabaseMock.setResults([
      // Get user phone_number
      { data: { phone_number: TEST_PHONE }, error: null },
      // No valid code found
      { data: null, error: null }
    ])

    const { POST } = await import('@/app/api/auth/sms/verify/route')
    const response = await POST(createRequest({ code: TEST_CODE }))

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('No valid verification code')
  })

  it('should return 400 when code is missing from body', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/auth/sms/verify/route')
    const response = await POST(createRequest({}))

    expect(response.status).toBe(400)
  })
})
