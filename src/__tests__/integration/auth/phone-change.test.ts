/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Build a fluent chain mock that records calls and returns configurable results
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
    'limit',
    'order',
    'gt'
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

const mockSendSms = vi.fn()
vi.mock('@/lib/auth/sms', () => ({
  sendSmsWithRetry: (...args: unknown[]) => mockSendSms(...args)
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

describe('Phone Change API', () => {
  const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long!'
  const TEST_USER_ID = 'usr_SEED000000000000000001'

  const authenticatedUser = {
    user_id: TEST_USER_ID,
    phone_verified: true,
    phone_verified_at: 1710000000000,
    company_id: 'cmp_SEED000000000000000001',
    line_user_id: 'U_test',
    role: 'member'
  }

  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', TEST_JWT_SECRET)
    mockGetCurrentUser.mockReset()
    mockSendSms.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  function createRequest(body: object) {
    return new Request('http://localhost:3000/api/auth/phone/change', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': `10.0.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`
      },
      body: JSON.stringify(body)
    })
  }

  it('should change phone number successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // 1. Get current user info from DB
      {
        data: {
          phone_number: '+819011111111',
          phone_verified: true,
          phone_verified_at: '2026-03-12T00:00:00Z'
        },
        error: null
      },
      // 2. Duplicate check: no existing user with new number
      { data: null, error: null },
      // 3. Update user phone_number + phone_verified=false
      {
        data: {
          id: TEST_USER_ID,
          phone_number: '+819012345678',
          phone_verified: false
        },
        error: null
      },
      // 4. Delete existing unverified codes
      { data: null, error: null },
      // 5. Insert new verification code
      { data: { id: 'sms_SEED000000000000000001' }, error: null }
    ])
    mockSendSms.mockResolvedValue(undefined)

    const { POST } = await import('@/app/api/auth/phone/change/route')
    const response = await POST(createRequest({ newPhoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.success).toBe(true)
    expect(data.maskedPhone).toBe('090-****-5678')

    // Verify SMS was sent
    expect(mockSendSms).toHaveBeenCalledTimes(1)
    const [to] = mockSendSms.mock.calls[0]
    expect(to).toBe('+819012345678')

    // Verify JWT cookie was set
    const cookie = response.headers.get('set-cookie')
    expect(cookie).toContain('enjine_session')
  })

  it('should return 200 no-op for same phone number', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // 1. Get current user: same phone as request
      {
        data: {
          phone_number: '+819012345678',
          phone_verified: true,
          phone_verified_at: '2026-03-12T00:00:00Z'
        },
        error: null
      }
    ])

    const { POST } = await import('@/app/api/auth/phone/change/route')
    const response = await POST(createRequest({ newPhoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.success).toBe(true)
    expect(data.noChange).toBe(true)

    // SMS should NOT be sent
    expect(mockSendSms).not.toHaveBeenCalled()
  })

  it('should return 409 for duplicate phone number', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // 1. Get current user
      {
        data: {
          phone_number: '+819011111111',
          phone_verified: true,
          phone_verified_at: '2026-03-12T00:00:00Z'
        },
        error: null
      },
      // 2. Duplicate check: phone already registered
      { data: { id: 'other-user-id' }, error: null }
    ])

    const { POST } = await import('@/app/api/auth/phone/change/route')
    const response = await POST(createRequest({ newPhoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(409)
    const data = await response.json()
    expect(data.error).toBe('phone_already_registered')
  })

  it('should return 400 for invalid phone format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/auth/phone/change/route')
    const response = await POST(createRequest({ newPhoneNumber: '03-1234-5678' }))

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toBe('invalid_phone_format')
  })

  it('should return 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/auth/phone/change/route')
    const response = await POST(createRequest({ newPhoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(401)
    const data = await response.json()
    expect(data.error).toBe('unauthorized')
  })

  it('should rollback on SMS send failure', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // 1. Get current user
      {
        data: {
          phone_number: '+819011111111',
          phone_verified: true,
          phone_verified_at: '2026-03-12T00:00:00Z'
        },
        error: null
      },
      // 2. Duplicate check
      { data: null, error: null },
      // 3. Update user
      {
        data: {
          id: TEST_USER_ID,
          phone_number: '+819012345678',
          phone_verified: false
        },
        error: null
      },
      // 4. Delete existing codes
      { data: null, error: null },
      // 5. Insert new code
      { data: { id: 'sms_SEED000000000000000002' }, error: null },
      // 6. Compensation: delete code
      { data: null, error: null },
      // 7. Compensation: rollback user phone
      { data: { id: TEST_USER_ID }, error: null }
    ])
    mockSendSms.mockRejectedValue(new Error('SNS error'))

    const { POST } = await import('@/app/api/auth/phone/change/route')
    const response = await POST(createRequest({ newPhoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(500)
    const data = await response.json()
    expect(data.error).toBe('internal_error')
  })

  it('should store a plaintext code and skip SMS delivery in E2E mode', async () => {
    vi.stubEnv('E2E_TEST', 'true')
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      {
        data: {
          phone_number: '+819011111111',
          phone_verified: true,
          phone_verified_at: '2026-03-12T00:00:00Z'
        },
        error: null
      },
      { data: null, error: null },
      {
        data: {
          id: TEST_USER_ID,
          phone_number: '+819012345678',
          phone_verified: false
        },
        error: null
      },
      { data: null, error: null },
      { data: { id: 'sms_SEED000000000000000003' }, error: null }
    ])

    const { POST } = await import('@/app/api/auth/phone/change/route')
    const response = await POST(createRequest({ newPhoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(200)
    expect(mockSendSms).not.toHaveBeenCalled()

    const insertCall = supabaseMock.calls.find(
      (call) => call.table === 'sms_verification_codes' && call.method === 'insert'
    )
    expect(insertCall).toBeDefined()

    const insertedRecord = insertCall?.args[0] as { code: string }
    expect(insertedRecord.code).toMatch(/^\d{6}$/)
  })

  it('should return 400 for missing newPhoneNumber', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/auth/phone/change/route')
    const response = await POST(createRequest({}))

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toBe('invalid_phone_format')
  })
})
