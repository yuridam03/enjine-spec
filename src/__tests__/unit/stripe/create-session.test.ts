// @vitest-environment node
import { NextRequest } from 'next/server'
import { describe, it, expect, vi, beforeEach } from 'vitest'

// --- Mocks ---

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

// Queue-based Supabase mock
let resolveQueue: Array<{ data: unknown; error: unknown }> = []
let resolveIndex = 0

function queueResponse(resp: { data: unknown; error: unknown }) {
  resolveQueue.push(resp)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = ['from', 'select', 'eq', 'update']
chainMethods.forEach((method) => {
  mockSupabaseChain[method] = vi.fn(() => mockSupabaseChain)
})

mockSupabaseChain.single = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

mockSupabaseChain.then = function (
  resolve: (v: unknown) => unknown,
  reject?: (e: unknown) => unknown
) {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val).then(resolve, reject)
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockSupabaseChain,
}))

// Stripe mock
const mockVerificationSessionsCreate = vi.fn()
const mockVerificationSessionsRetrieve = vi.fn()
const mockStripeClient = {
  identity: {
    verificationSessions: {
      create: (...args: unknown[]) => mockVerificationSessionsCreate(...args),
      retrieve: (...args: unknown[]) => mockVerificationSessionsRetrieve(...args),
    },
  },
}
vi.mock('@/lib/stripe/client', () => ({
  getStripeClient: () => mockStripeClient,
}))

// --- Test data ---

const ADMIN_USER = {
  user_id: 'usr_TEST000000000000000001',
  company_id: 'cmp_TEST000000000000000001',
  line_user_id: 'Utest1234567890',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: 1710000000000,
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 86400,
}

const MEMBER_USER = {
  ...ADMIN_USER,
  role: 'member' as const,
}

const ACTIVE_COMPANY = {
  id: 'cmp_TEST000000000000000001',
  name: 'テスト建設',
  status: 'active',
  identity_verification_status: 'none',
  stripe_identity_session_id: null,
}

function makeRequest() {
  return new NextRequest('http://localhost/api/identity/create-session', { method: 'POST' })
}

// --- Tests ---

describe('POST /api/identity/create-session', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://localhost:3000')
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...ADMIN_USER, phone_verified: false })
    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toBe('Phone verification required')
  })

  it('returns 403 when no company membership', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...ADMIN_USER, company_id: null })
    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toBe('Company membership required')
  })

  it('returns 403 when user is member (not admin)', async () => {
    mockGetCurrentUser.mockResolvedValue(MEMBER_USER)
    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toBe('Only company admin can perform identity verification')
  })

  it('returns 404 when company not found', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: null, error: { message: 'not found' } })
    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBe('Company not found')
  })

  it('returns 403 when company is not active (provisional)', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: { ...ACTIVE_COMPANY, status: 'provisional' }, error: null })
    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toBe('Active company required for identity verification')
  })

  it('returns 409 when verification is already pending', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({
      data: { ...ACTIVE_COMPANY, identity_verification_status: 'pending', stripe_identity_session_id: null },
      error: null,
    })
    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toBe('Identity verification is already in progress')
  })

  it('returns 409 when verification is already completed (verified)', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({
      data: { ...ACTIVE_COMPANY, identity_verification_status: 'verified' },
      error: null,
    })
    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toBe('Identity verification is already completed')
  })

  it('allows re-creation when pending session is canceled/failed on Stripe side', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({
      data: {
        ...ACTIVE_COMPANY,
        identity_verification_status: 'pending',
        stripe_identity_session_id: 'vs_test_canceled',
      },
      error: null,
    })
    // Stripe retrieve returns canceled session
    mockVerificationSessionsRetrieve.mockResolvedValue({ status: 'canceled' })
    // DB update for failed status
    queueResponse({ data: null, error: null })
    // Stripe create new session
    mockVerificationSessionsCreate.mockResolvedValue({
      id: 'vs_test_new_session',
      url: 'https://verify.stripe.com/new',
    })
    // DB update for new pending status
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.url).toBe('https://verify.stripe.com/new')
    expect(body.sessionId).toBe('vs_test_new_session')
  })

  it('returns 200 with url on successful session creation', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    mockVerificationSessionsCreate.mockResolvedValue({
      id: 'vs_test_123',
      url: 'https://verify.stripe.com/test',
    })
    // DB update
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.url).toBe('https://verify.stripe.com/test')
    expect(body.sessionId).toBe('vs_test_123')
  })

  it('creates session with correct Stripe parameters', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    mockVerificationSessionsCreate.mockResolvedValue({
      id: 'vs_test_456',
      url: 'https://verify.stripe.com/test',
    })
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/identity/create-session/route')
    await POST(makeRequest())

    expect(mockVerificationSessionsCreate).toHaveBeenCalledWith({
      type: 'document',
      options: {
        document: {
          allowed_types: ['passport', 'id_card', 'driving_license'],
        },
      },
      metadata: {
        companyId: 'cmp_TEST000000000000000001',
        userId: 'usr_TEST000000000000000001',
      },
      return_url: 'http://localhost:3000/company',
    })
  })

  it('updates DB with pending status and session id', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    mockVerificationSessionsCreate.mockResolvedValue({
      id: 'vs_test_789',
      url: 'https://verify.stripe.com/test',
    })
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/identity/create-session/route')
    await POST(makeRequest())

    expect(mockSupabaseChain.update).toHaveBeenCalledWith({
      identity_verification_status: 'pending',
      stripe_identity_session_id: 'vs_test_789',
    })
  })

  it('returns 500 when DB update fails', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    mockVerificationSessionsCreate.mockResolvedValue({
      id: 'vs_test_fail',
      url: 'https://verify.stripe.com/test',
    })
    // DB update fails
    queueResponse({ data: null, error: { message: 'DB error' } })

    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.error).toBe('Failed to initiate verification')
  })

  it('returns 502 and rolls back DB when Stripe returns session without URL', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    mockVerificationSessionsCreate.mockResolvedValue({
      id: 'vs_test_no_url',
      url: null,
    })
    // DB update for pending
    queueResponse({ data: null, error: null })
    // DB rollback to failed
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(502)
    const body = await res.json()
    expect(body.error).toBe('Verification session URL not available')
    // Verify DB was rolled back
    expect(mockSupabaseChain.update).toHaveBeenLastCalledWith({
      identity_verification_status: 'failed',
      stripe_identity_session_id: null,
    })
  })

  it('syncs DB to verified when pending session is already verified on Stripe (webhook missed)', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({
      data: {
        ...ACTIVE_COMPANY,
        identity_verification_status: 'pending',
        stripe_identity_session_id: 'vs_test_verified',
      },
      error: null,
    })
    // Stripe retrieve returns verified session
    mockVerificationSessionsRetrieve.mockResolvedValue({ status: 'verified' })
    // DB update to verified
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toBe('Identity verification is already completed')
    expect(mockSupabaseChain.update).toHaveBeenCalledWith({
      identity_verification_status: 'verified',
    })
  })

  it('returns 500 when Stripe API throws', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    mockVerificationSessionsCreate.mockRejectedValue(new Error('Stripe API error'))

    const { POST } = await import('@/app/api/identity/create-session/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.error).toBe('Failed to create verification session')
  })
})
