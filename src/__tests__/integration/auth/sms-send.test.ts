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
    // Make the chain thenable for operations that don't end with single/maybeSingle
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
  getCurrentUser: () => mockGetCurrentUser()
}))

describe('SMS Send API', () => {
  const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long!'
  const TEST_USER_ID = 'usr_SEED000000000000000001'

  const authenticatedUser = {
    user_id: TEST_USER_ID,
    phone_verified: false,
    phone_verified_at: null,
    company_id: null,
    line_user_id: 'U_test',
    role: 'member'
  }

  // First DB result for initial registration: user has no phone yet
  const dbUserNoPhone = { data: { phone_number: null, phone_verified: false }, error: null }
  // First DB result for resend: user already has a phone
  const dbUserWithPhone = {
    data: { phone_number: '+819012345678', phone_verified: false },
    error: null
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
    return new Request('http://localhost:3000/api/auth/sms/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': `192.168.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`
      },
      body: JSON.stringify(body)
    })
  }

  it('should send verification code successfully (initial registration)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // 1. DB user lookup: no phone yet
      dbUserNoPhone,
      // 2. Duplicate check: no existing user
      { data: null, error: null },
      // 3. Update user phone_number
      { data: { id: TEST_USER_ID }, error: null },
      // 4. Delete existing codes
      { data: null, error: null },
      // 5. Insert new code
      { data: { id: 'sms_SEED000000000000000001' }, error: null }
    ])
    mockSendSms.mockResolvedValue(undefined)

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.message).toBe('Verification code sent')

    // Verify SMS was sent with a 6-digit code
    expect(mockSendSms).toHaveBeenCalledTimes(1)
    const [to, code] = mockSendSms.mock.calls[0]
    expect(to).toBe('+819012345678')
    expect(code).toMatch(/^\d{6}$/)
  })

  it('should resend to existing phone number when user already has one', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // 1. DB user lookup: has phone (resend mode)
      dbUserWithPhone,
      // 2. Delete existing codes
      { data: null, error: null },
      // 3. Insert new code
      { data: { id: 'sms_SEED000000000000000002' }, error: null }
    ])
    mockSendSms.mockResolvedValue(undefined)

    const { POST } = await import('@/app/api/auth/sms/send/route')
    // Body phoneNumber is ignored when user already has a phone
    const response = await POST(createRequest({ phoneNumber: '080-9999-8888' }))

    expect(response.status).toBe(200)
    // SMS should be sent to DB phone, not the body phone
    expect(mockSendSms).toHaveBeenCalledTimes(1)
    const [to] = mockSendSms.mock.calls[0]
    expect(to).toBe('+819012345678') // DB phone, not 080-9999-8888
  })

  it('should allow resend when JWT is stale but DB phone_verified is false', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: true,
      company_id: 'cmp_SEED000000000000000001'
    })
    supabaseMock.setResults([
      // DB state after phone change: unverified with a stored number
      dbUserWithPhone,
      // Delete existing codes
      { data: null, error: null },
      // Insert new code
      { data: { id: 'sms_SEED000000000000000009' }, error: null }
    ])
    mockSendSms.mockResolvedValue(undefined)

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({}))

    expect(response.status).toBe(200)
    expect(mockSendSms).toHaveBeenCalledTimes(1)
    const [to] = mockSendSms.mock.calls[0]
    expect(to).toBe('+819012345678')
  })

  it('should return 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(401)
  })

  it('should return 400 for invalid phone number format (initial registration)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // DB user lookup: no phone yet → initial registration mode
      dbUserNoPhone
    ])

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '03-1234-5678' }))

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Invalid phone number')
  })

  it('should return 400 when phone already verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: true
    })
    supabaseMock.setResults([
      {
        data: { phone_number: '+819012345678', phone_verified: true },
        error: null
      }
    ])

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('already verified')
  })

  it('should return 409 for duplicate phone number (verified user)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // DB user lookup: no phone yet
      dbUserNoPhone,
      // Duplicate check: found verified user
      {
        data: { id: 'other-user-id', phone_verified: true },
        error: null
      }
    ])

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(409)
    const data = await response.json()
    expect(data.error).toContain('already registered')
  })

  it('should clear abandoned provisional phone and proceed', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // DB user lookup: no phone yet
      dbUserNoPhone,
      // Duplicate check: found unverified user (abandoned)
      {
        data: { id: 'abandoned-user-id', phone_verified: false },
        error: null
      },
      // Clear abandoned user's phone (update)
      { data: null, error: null },
      // Update current user phone_number
      { data: { id: TEST_USER_ID }, error: null },
      // Delete existing codes
      { data: null, error: null },
      // Insert new code
      { data: { id: 'sms_SEED000000000000000003' }, error: null }
    ])
    mockSendSms.mockResolvedValue(undefined)

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(200)
  })

  it('should return 400 when phoneNumber is missing and user has no phone', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // DB user lookup: no phone yet
      dbUserNoPhone
    ])

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({}))

    expect(response.status).toBe(400)
  })

  it('should return 500 when SMS send fails and cleanup code record', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // DB user lookup: no phone yet
      dbUserNoPhone,
      // Duplicate check
      { data: null, error: null },
      // Update user phone_number
      { data: { id: TEST_USER_ID }, error: null },
      // Delete existing codes
      { data: null, error: null },
      // Insert new code
      { data: { id: 'sms_SEED000000000000000004' }, error: null },
      // Cleanup delete (compensation)
      { data: null, error: null }
    ])
    mockSendSms.mockRejectedValue(new Error('SNS error'))

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(500)
    const data = await response.json()
    expect(data.error).toContain('SMS service temporarily unavailable')
  })

  it('should skip SMS delivery and store a plaintext verification code in E2E mode', async () => {
    vi.stubEnv('E2E_TEST', 'true')
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      dbUserNoPhone,
      { data: null, error: null },
      { data: { id: TEST_USER_ID }, error: null },
      { data: null, error: null },
      { data: { id: 'sms_SEED000000000000000005' }, error: null }
    ])

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(200)
    expect(mockSendSms).not.toHaveBeenCalled()

    const insertCall = [...supabaseMock.calls]
      .reverse()
      .find((call) => call.table === 'sms_verification_codes' && call.method === 'insert')

    expect(insertCall).toBeDefined()

    const insertPayload = insertCall?.args[0] as
      | { code: string }
      | Array<{ code: string }>
      | undefined
    const insertedRecord = Array.isArray(insertPayload) ? insertPayload[0] : insertPayload

    expect(insertedRecord?.code).toMatch(/^\d{6}$/)

    const deleteCalls = supabaseMock.calls.filter(
      (call) => call.table === 'sms_verification_codes' && call.method === 'delete'
    )
    expect(deleteCalls).toHaveLength(1)
  })

  it('should skip SMS delivery in bypass mode', async () => {
    vi.stubEnv('SMS_VERIFICATION_BYPASS', 'true')
    vi.stubEnv('SMS_BYPASS_CODE', '654321')
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      dbUserNoPhone,
      { data: null, error: null },
      { data: { id: TEST_USER_ID }, error: null },
      { data: null, error: null },
      { data: { id: 'sms_SEED000000000000000010' }, error: null }
    ])

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(200)
    expect(mockSendSms).not.toHaveBeenCalled()

    const insertCall = [...supabaseMock.calls]
      .reverse()
      .find((call) => call.table === 'sms_verification_codes' && call.method === 'insert')

    const insertPayload = insertCall?.args[0] as
      | { code: string }
      | Array<{ code: string }>
      | undefined
    const insertedRecord = Array.isArray(insertPayload) ? insertPayload[0] : insertPayload

    expect(insertedRecord?.code).toBe('654321')
  })

  it('should store a hashed verification code outside E2E mode', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      dbUserNoPhone,
      { data: null, error: null },
      { data: { id: TEST_USER_ID }, error: null },
      { data: null, error: null },
      { data: { id: 'sms_SEED000000000000000006' }, error: null }
    ])
    mockSendSms.mockResolvedValue(undefined)

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(200)

    const insertCall = [...supabaseMock.calls]
      .reverse()
      .find((call) => call.table === 'sms_verification_codes' && call.method === 'insert')

    expect(insertCall).toBeDefined()

    const insertPayload = insertCall?.args[0] as
      | { code: string }
      | Array<{ code: string }>
      | undefined
    const insertedRecord = Array.isArray(insertPayload) ? insertPayload[0] : insertPayload

    expect(insertedRecord?.code).toMatch(/^[a-f0-9]{64}$/)
    expect(insertedRecord?.code).not.toMatch(/^\d{6}$/)
  })

  it('should return 409 on UNIQUE constraint violation during phone update', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      // DB user lookup: no phone yet
      dbUserNoPhone,
      // Duplicate check: no existing user
      { data: null, error: null },
      // Update user phone_number: UNIQUE violation
      { data: null, error: { code: '23505', message: 'duplicate key' } }
    ])

    const { POST } = await import('@/app/api/auth/sms/send/route')
    const response = await POST(createRequest({ phoneNumber: '090-1234-5678' }))

    expect(response.status).toBe(409)
  })
})
