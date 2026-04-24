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
const chainMethods = ['from', 'select', 'eq', 'update', 'insert', 'delete', 'in']
chainMethods.forEach((method) => {
  mockSupabaseChain[method] = vi.fn(() => mockSupabaseChain)
})

mockSupabaseChain.single = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

mockSupabaseChain.then = function (
  resolve: (v: unknown) => unknown,
  reject?: (e: unknown) => unknown,
) {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val).then(resolve, reject)
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockSupabaseChain,
}))

// Stripe mock
const mockCheckoutSessionsCreate = vi.fn()
const mockStripeClient = {
  checkout: {
    sessions: {
      create: (...args: unknown[]) => mockCheckoutSessionsCreate(...args),
    },
  },
}
vi.mock('@/lib/stripe/client', () => ({
  getStripeClient: () => mockStripeClient,
}))

// Mock generatePrefixedId
vi.mock('@/lib/id', () => ({
  generatePrefixedId: () => 'asc_TEST000000000000000001',
  ID_PREFIXES: { antiSocialCheck: 'asc' },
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
  anti_social_check_status: 'none',
}

function makeRequest() {
  return new NextRequest('http://localhost/api/antisocial-check/apply', { method: 'POST' })
}

// --- Tests ---

describe('POST /api/antisocial-check/apply', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://localhost:3000')
    vi.stubEnv('ANTISOCIAL_CHECK_PRICE_JPY', '10000')
    vi.stubEnv('STRIPE_ANTISOCIAL_CHECK_PRICE_ID', '')
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...ADMIN_USER, phone_verified: false })
    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toBe('Phone verification required')
  })

  it('returns 403 when no company membership', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...ADMIN_USER, company_id: null })
    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toBe('Company membership required')
  })

  it('returns 403 when user is member (not admin)', async () => {
    mockGetCurrentUser.mockResolvedValue(MEMBER_USER)
    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toBe('Only company admin can apply for anti-social check')
  })

  it('returns 404 when company not found', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: null, error: { message: 'not found' } })
    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBe('Company not found')
  })

  it('returns 403 when company is provisional', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: { ...ACTIVE_COMPANY, status: 'provisional' }, error: null })
    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toBe('Active company required for anti-social check')
  })

  it('returns 400 when anti_social_check_status is pending', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({
      data: { ...ACTIVE_COMPANY, anti_social_check_status: 'pending' },
      error: null,
    })
    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Anti-social check is already in progress')
  })

  it('returns 400 when anti_social_check_status is verified', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({
      data: { ...ACTIVE_COMPANY, anti_social_check_status: 'verified' },
      error: null,
    })
    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Anti-social check is already verified')
  })

  it('returns 200 with checkoutUrl on successful application (none)', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    // Company lookup
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    // Delete existing payment_pending (cleanup)
    queueResponse({ data: null, error: null })
    // Insert new anti_social_check record
    queueResponse({
      data: { id: 'asc_TEST000000000000000001' },
      error: null,
    })
    // Stripe checkout session create
    mockCheckoutSessionsCreate.mockResolvedValue({
      id: 'cs_test_123',
      url: 'https://checkout.stripe.com/test',
    })
    // Update anti_social_check with stripe session id
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.checkoutUrl).toBe('https://checkout.stripe.com/test')
  })

  it('returns 200 on re-application after failed check', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    // Company lookup
    queueResponse({
      data: { ...ACTIVE_COMPANY, anti_social_check_status: 'failed' },
      error: null,
    })
    // Delete existing payment_pending
    queueResponse({ data: null, error: null })
    // Insert new record
    queueResponse({
      data: { id: 'asc_TEST000000000000000001' },
      error: null,
    })
    // Stripe checkout session
    mockCheckoutSessionsCreate.mockResolvedValue({
      id: 'cs_test_456',
      url: 'https://checkout.stripe.com/test2',
    })
    // Update with stripe session id
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.checkoutUrl).toBe('https://checkout.stripe.com/test2')
  })

  it('creates Stripe checkout session with correct parameters (price_data fallback)', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    queueResponse({ data: null, error: null }) // cleanup
    queueResponse({
      data: { id: 'asc_TEST000000000000000001' },
      error: null,
    })
    mockCheckoutSessionsCreate.mockResolvedValue({
      id: 'cs_test_789',
      url: 'https://checkout.stripe.com/test3',
    })
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    await POST(makeRequest())

    expect(mockCheckoutSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'payment',
        line_items: [
          {
            price_data: {
              currency: 'jpy',
              unit_amount: 10000,
              product_data: { name: '反社チェック' },
            },
            quantity: 1,
          },
        ],
        metadata: {
          anti_social_check_id: 'asc_TEST000000000000000001',
          company_id: 'cmp_TEST000000000000000001',
        },
        client_reference_id: 'cmp_TEST000000000000000001',
        success_url: 'http://localhost:3000/antisocial-check/success?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: 'http://localhost:3000/antisocial-check/cancel',
      }),
    )
  })

  it('uses Price ID when STRIPE_ANTISOCIAL_CHECK_PRICE_ID is set', async () => {
    vi.stubEnv('STRIPE_ANTISOCIAL_CHECK_PRICE_ID', 'price_test_123')
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    queueResponse({ data: null, error: null }) // cleanup
    queueResponse({
      data: { id: 'asc_TEST000000000000000001' },
      error: null,
    })
    mockCheckoutSessionsCreate.mockResolvedValue({
      id: 'cs_test_price_id',
      url: 'https://checkout.stripe.com/price',
    })
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    await POST(makeRequest())

    expect(mockCheckoutSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [{ price: 'price_test_123', quantity: 1 }],
      }),
    )
  })

  it('returns 500 when DB insert fails', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    queueResponse({ data: null, error: null }) // cleanup
    // Insert fails
    queueResponse({ data: null, error: { message: 'DB error' } })

    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.error).toBe('Failed to create anti-social check record')
  })

  it('returns 500 when Stripe API throws', async () => {
    mockGetCurrentUser.mockResolvedValue(ADMIN_USER)
    queueResponse({ data: ACTIVE_COMPANY, error: null })
    queueResponse({ data: null, error: null }) // cleanup
    queueResponse({
      data: { id: 'asc_TEST000000000000000001' },
      error: null,
    })
    mockCheckoutSessionsCreate.mockRejectedValue(new Error('Stripe API error'))

    const { POST } = await import('@/app/api/antisocial-check/apply/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.error).toBe('Failed to create checkout session')
  })
})
