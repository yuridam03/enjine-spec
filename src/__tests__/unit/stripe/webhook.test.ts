// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Mocks ---

// Queue-based Supabase mock
let resolveQueue: Array<{ data: unknown; error: unknown }> = []
let resolveIndex = 0

function queueResponse(resp: { data: unknown; error: unknown }) {
  resolveQueue.push(resp)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = ['from', 'select', 'eq', 'update', 'insert']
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
const mockConstructEvent = vi.fn()
const mockStripeClient = {
  webhooks: {
    constructEvent: (...args: unknown[]) => mockConstructEvent(...args),
  },
}
vi.mock('@/lib/stripe/client', () => ({
  getStripeClient: () => mockStripeClient,
}))

// Notification mocks
const mockCreateNotificationsForCompany = vi.fn().mockResolvedValue(undefined)
vi.mock('@/lib/notifications/service', () => ({
  createNotificationsForCompany: (...args: unknown[]) =>
    mockCreateNotificationsForCompany(...args),
}))

const mockSendLineNotificationsForCompany = vi.fn().mockResolvedValue(undefined)
vi.mock('@/lib/notifications/line-messaging', () => ({
  sendLineNotificationsForCompany: (...args: unknown[]) =>
    mockSendLineNotificationsForCompany(...args),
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

const COMPANY_ID = 'cmp_TEST000000000000000001'
const SESSION_ID = 'vs_test_session_123'

const PENDING_COMPANY = {
  id: COMPANY_ID,
  identity_verification_status: 'pending',
  stripe_identity_session_id: SESSION_ID,
}

function makeVerificationSession(overrides: Record<string, unknown> = {}) {
  return {
    id: SESSION_ID,
    metadata: { companyId: COMPANY_ID },
    ...overrides,
  }
}

function makeRequest(body: string, signature: string | null = 'sig_test') {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (signature) {
    headers.set('stripe-signature', signature)
  }
  return new NextRequest('http://localhost:3000/api/webhooks/stripe', {
    method: 'POST',
    body,
    headers,
  })
}

function makeStripeEvent(type: string, session: Record<string, unknown> = makeVerificationSession()) {
  return { type, data: { object: session } }
}

// --- Tests ---

describe('POST /api/webhooks/stripe', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_test_secret')
  })

  it('returns 400 when stripe-signature header is missing', async () => {
    const { POST } = await import('@/app/api/webhooks/stripe/route')
    const req = makeRequest('{}', null)
    const res = await POST(req)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Missing stripe-signature header')
  })

  it('returns 500 when STRIPE_WEBHOOK_SECRET is not configured', async () => {
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', '')
    const { POST } = await import('@/app/api/webhooks/stripe/route')
    const req = makeRequest('{}')
    const res = await POST(req)
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.error).toBe('Webhook secret not configured')
  })

  it('returns 400 when signature verification fails', async () => {
    mockConstructEvent.mockImplementation(() => {
      throw new Error('Signature verification failed')
    })
    const { POST } = await import('@/app/api/webhooks/stripe/route')
    const req = makeRequest('{}')
    const res = await POST(req)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Invalid signature')
  })

  it('returns 200 for unknown/ignored event types', async () => {
    mockConstructEvent.mockReturnValue(
      makeStripeEvent('identity.verification_session.created'),
    )
    const { POST } = await import('@/app/api/webhooks/stripe/route')
    const req = makeRequest('{}')
    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.received).toBe(true)
    // No DB calls should be made
    expect(mockSupabaseChain.from).not.toHaveBeenCalled()
  })

  describe('identity.verification_session.verified', () => {
    it('updates company status to verified and sends notifications', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.verified'),
      )
      // Company lookup
      queueResponse({ data: PENDING_COMPANY, error: null })
      // DB update
      queueResponse({ data: null, error: null })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).toHaveBeenCalledWith({
        identity_verification_status: 'verified',
      })
      expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith({
        companyId: COMPANY_ID,
        type: 'identity_verified',
        title: '本人確認が完了しました',
        body: '本人確認（Stripe Identity）が承認されました。認証済みバッジがプロフィールに表示されます',
        referenceId: COMPANY_ID,
      })
      expect(mockSendLineNotificationsForCompany).toHaveBeenCalledWith(
        COMPANY_ID,
        'identity_verified',
        {},
      )
    })

    it('skips update when already verified (idempotency)', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.verified'),
      )
      queueResponse({
        data: { ...PENDING_COMPANY, identity_verification_status: 'verified' },
        error: null,
      })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
      expect(mockCreateNotificationsForCompany).not.toHaveBeenCalled()
    })

    it('skips update when session_id mismatches', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.verified', {
          ...makeVerificationSession(),
          id: 'vs_different_session',
        }),
      )
      queueResponse({ data: PENDING_COMPANY, error: null })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
    })

    it('skips update when company not found', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.verified'),
      )
      queueResponse({ data: null, error: null })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
    })

    it('skips update when metadata has no companyId', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.verified', {
          id: SESSION_ID,
          metadata: {},
        }),
      )

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.from).not.toHaveBeenCalled()
    })
  })

  describe('identity.verification_session.requires_input', () => {
    it('updates company status to failed and sends notifications', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.requires_input'),
      )
      queueResponse({ data: PENDING_COMPANY, error: null })
      queueResponse({ data: null, error: null })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).toHaveBeenCalledWith({
        identity_verification_status: 'failed',
      })
      expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith({
        companyId: COMPANY_ID,
        type: 'identity_failed',
        title: '本人確認に失敗しました',
        body: '本人確認の審査が通りませんでした。再度お試しいただけます',
        referenceId: COMPANY_ID,
      })
      expect(mockSendLineNotificationsForCompany).toHaveBeenCalledWith(
        COMPANY_ID,
        'identity_failed',
        {},
      )
    })

    it('does not downgrade verified status (transition guard)', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.requires_input'),
      )
      queueResponse({
        data: { ...PENDING_COMPANY, identity_verification_status: 'verified' },
        error: null,
      })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
      expect(mockCreateNotificationsForCompany).not.toHaveBeenCalled()
    })

    it('skips when already failed (idempotency)', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.requires_input'),
      )
      queueResponse({
        data: { ...PENDING_COMPANY, identity_verification_status: 'failed' },
        error: null,
      })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
    })
  })

  describe('identity.verification_session.canceled', () => {
    it('updates company status to failed', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.canceled'),
      )
      queueResponse({ data: PENDING_COMPANY, error: null })
      queueResponse({ data: null, error: null })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).toHaveBeenCalledWith({
        identity_verification_status: 'failed',
      })
    })
  })

  describe('identity.verification_session.expired', () => {
    it('updates company status to failed', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.expired'),
      )
      queueResponse({ data: PENDING_COMPANY, error: null })
      queueResponse({ data: null, error: null })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).toHaveBeenCalledWith({
        identity_verification_status: 'failed',
      })
    })
  })

  describe('notification failure resilience', () => {
    it('returns 200 even when notification sending throws', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.verified'),
      )
      queueResponse({ data: PENDING_COMPANY, error: null })
      queueResponse({ data: null, error: null })
      mockCreateNotificationsForCompany.mockRejectedValue(
        new Error('Notification DB error'),
      )

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).toHaveBeenCalledWith({
        identity_verification_status: 'verified',
      })
    })
  })

  describe('Supabase select error handling', () => {
    it('returns 200 and skips processing when company select fails', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('identity.verification_session.verified'),
      )
      queueResponse({ data: null, error: { message: 'DB connection error' } })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
      expect(mockCreateNotificationsForCompany).not.toHaveBeenCalled()
    })
  })

  // --- checkout.session.completed (antisocial check payment) ---

  describe('checkout.session.completed', () => {
    const ASC_ID = 'asc_TEST000000000000000001'
    const CHECKOUT_SESSION_ID = 'cs_test_checkout_123'

    function makeCheckoutSession(overrides: Record<string, unknown> = {}) {
      return {
        id: CHECKOUT_SESSION_ID,
        payment_status: 'paid',
        payment_intent: 'pi_test_123',
        metadata: {
          anti_social_check_id: ASC_ID,
          company_id: COMPANY_ID,
        },
        ...overrides,
      }
    }

    it('updates anti_social_check to paid and company status to pending', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('checkout.session.completed', makeCheckoutSession()),
      )
      // anti_social_checks lookup
      queueResponse({
        data: { id: ASC_ID, status: 'payment_pending', company_id: COMPANY_ID },
        error: null,
      })
      // Company lookup for status check
      queueResponse({
        data: { id: COMPANY_ID, status: 'active' },
        error: null,
      })
      // Update anti_social_checks status to paid
      queueResponse({ data: null, error: null })
      // Update companies anti_social_check_status to pending
      queueResponse({ data: null, error: null })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
        expect.objectContaining({
          companyId: COMPANY_ID,
          type: 'anti_social_check_paid',
        }),
      )
    })

    it('skips when payment_status is not paid', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('checkout.session.completed', makeCheckoutSession({
          payment_status: 'unpaid',
        })),
      )

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.from).not.toHaveBeenCalled()
    })

    it('skips when anti_social_check_id is missing from metadata', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('checkout.session.completed', makeCheckoutSession({
          metadata: { company_id: COMPANY_ID },
        })),
      )

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.from).not.toHaveBeenCalled()
    })

    it('skips when anti_social_check record not found', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('checkout.session.completed', makeCheckoutSession()),
      )
      queueResponse({ data: null, error: null })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
    })

    it('skips when already paid (idempotency)', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('checkout.session.completed', makeCheckoutSession()),
      )
      queueResponse({
        data: { id: ASC_ID, status: 'paid', company_id: COMPANY_ID },
        error: null,
      })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
    })

    it('skips when company is not active', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('checkout.session.completed', makeCheckoutSession()),
      )
      queueResponse({
        data: { id: ASC_ID, status: 'payment_pending', company_id: COMPANY_ID },
        error: null,
      })
      queueResponse({
        data: { id: COMPANY_ID, status: 'suspended' },
        error: null,
      })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
    })

    it('returns 200 even when notification fails', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('checkout.session.completed', makeCheckoutSession()),
      )
      queueResponse({
        data: { id: ASC_ID, status: 'payment_pending', company_id: COMPANY_ID },
        error: null,
      })
      queueResponse({
        data: { id: COMPANY_ID, status: 'active' },
        error: null,
      })
      queueResponse({ data: null, error: null }) // update anti_social_checks
      queueResponse({ data: null, error: null }) // update companies
      mockCreateNotificationsForCompany.mockRejectedValue(new Error('notification error'))

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
    })
  })

  describe('checkout.session.expired', () => {
    const ASC_ID = 'asc_TEST000000000000000001'

    it('logs and returns 200 without modifying status', async () => {
      mockConstructEvent.mockReturnValue(
        makeStripeEvent('checkout.session.expired', {
          id: 'cs_test_expired',
          metadata: {
            anti_social_check_id: ASC_ID,
            company_id: COMPANY_ID,
          },
        }),
      )

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeRequest('{}')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(mockSupabaseChain.update).not.toHaveBeenCalled()
    })
  })
})
