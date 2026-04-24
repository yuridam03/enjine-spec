// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Mocks ---

let resolveQueue: Array<{ data: unknown; error: unknown }> = []
let resolveIndex = 0

function queueResponse(resp: { data: unknown; error: unknown }) {
  resolveQueue.push(resp)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = [
  'from', 'select', 'eq', 'update', 'insert', 'delete',
  'in', 'lt', 'lte', 'gt', 'gte', 'is', 'not', 'neq',
]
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

const mockCheckAllFeedsHealth = vi.fn().mockResolvedValue({
  kyujinbox: {
    status: 'ok',
    url: 'https://enjine.app/feed/kyujinbox.xml',
    latencyMs: 10,
    jobCount: 1,
  },
  stanby: {
    status: 'ok',
    url: 'https://enjine.app/feed/stanby.xml',
    latencyMs: 11,
    jobCount: 1,
  },
})
vi.mock('@/lib/monitoring/feed-health', () => ({
  checkAllFeedsHealth: (...args: unknown[]) => mockCheckAllFeedsHealth(...args),
}))

const mockLogger = {
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
}
vi.mock('@/lib/monitoring', () => ({
  logger: mockLogger,
}))

// --- Helpers ---

function makeRequest(cronSecret?: string): NextRequest {
  const headers: Record<string, string> = {}
  if (cronSecret) {
    headers['authorization'] = `Bearer ${cronSecret}`
  }
  return new NextRequest('http://localhost:3000/api/cron/antisocial-check-expiry', {
    method: 'POST',
    headers,
  })
}

// --- Tests ---

describe('POST /api/cron/antisocial-check-expiry', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
    vi.stubEnv('CRON_SECRET', 'test-cron-secret')
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://enjine.app')
  })

  it('returns 401 when CRON_SECRET is missing', async () => {
    const { POST } = await import('@/app/api/cron/antisocial-check-expiry/route')
    const res = await POST(makeRequest())
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
  })

  it('returns 401 when CRON_SECRET is wrong', async () => {
    const { POST } = await import('@/app/api/cron/antisocial-check-expiry/route')
    const res = await POST(makeRequest('wrong-secret'))
    expect(res.status).toBe(401)
  })

  it('sends notifications for companies expiring within 30 days', async () => {
    const expiringCompany = {
      id: 'cmp_TEST000000000000000001',
      name: 'テスト建設',
      anti_social_check_expires_at: new Date(
        Date.now() + 15 * 24 * 60 * 60 * 1000,
      ).toISOString(),
    }

    // Step 1: Query companies expiring within 30 days
    queueResponse({ data: [expiringCompany], error: null })
    // Step 2: Check idempotency - no existing notifications today
    queueResponse({ data: [], error: null })
    // Step 3: Query expired companies
    queueResponse({ data: [], error: null })

    const { POST } = await import('@/app/api/cron/antisocial-check-expiry/route')
    const res = await POST(makeRequest('test-cron-secret'))
    expect(res.status).toBe(200)

    const body = await res.json()
    expect(body.notified).toBe(1)
    expect(body.expired).toBe(0)
    expect(body.feedChecks.kyujinbox.status).toBe('ok')

    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'cmp_TEST000000000000000001',
        type: 'anti_social_expiring',
      }),
    )
    expect(mockSendLineNotificationsForCompany).toHaveBeenCalledWith(
      'cmp_TEST000000000000000001',
      'anti_social_expiring',
      expect.any(Object),
    )
    expect(mockCheckAllFeedsHealth).toHaveBeenCalledWith(
      'https://enjine.app',
    )
  })

  it('skips companies already notified today (idempotency)', async () => {
    const expiringCompany = {
      id: 'cmp_TEST000000000000000001',
      name: 'テスト建設',
      anti_social_check_expires_at: new Date(
        Date.now() + 15 * 24 * 60 * 60 * 1000,
      ).toISOString(),
    }

    // Step 1: Query companies expiring within 30 days
    queueResponse({ data: [expiringCompany], error: null })
    // Step 2: Check idempotency - already notified today
    queueResponse({
      data: [{ reference_id: 'cmp_TEST000000000000000001' }],
      error: null,
    })
    // Step 3: Query expired companies
    queueResponse({ data: [], error: null })

    const { POST } = await import('@/app/api/cron/antisocial-check-expiry/route')
    const res = await POST(makeRequest('test-cron-secret'))
    expect(res.status).toBe(200)

    const body = await res.json()
    expect(body.notified).toBe(0)

    expect(mockCreateNotificationsForCompany).not.toHaveBeenCalled()
  })

  it('does not notify companies expiring beyond 30 days', async () => {
    // No companies in the 30-day window
    queueResponse({ data: [], error: null })
    // No expired companies
    queueResponse({ data: [], error: null })

    const { POST } = await import('@/app/api/cron/antisocial-check-expiry/route')
    const res = await POST(makeRequest('test-cron-secret'))
    expect(res.status).toBe(200)

    const body = await res.json()
    expect(body.notified).toBe(0)
    expect(body.expired).toBe(0)
  })

  it('resets expired companies status to none', async () => {
    const expiredCompany = {
      id: 'cmp_TEST000000000000000002',
      name: '期限切れ建設',
      anti_social_check_expires_at: new Date(
        Date.now() - 1 * 24 * 60 * 60 * 1000,
      ).toISOString(),
    }

    // Step 1: No companies expiring within 30 days
    queueResponse({ data: [], error: null })
    // Step 2: Query expired companies
    queueResponse({ data: [expiredCompany], error: null })
    // Step 3: Update expired company (status → none, expires_at → null)
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/cron/antisocial-check-expiry/route')
    const res = await POST(makeRequest('test-cron-secret'))
    expect(res.status).toBe(200)

    const body = await res.json()
    expect(body.expired).toBe(1)

    // Verify update was called with correct values
    expect(mockSupabaseChain.from).toHaveBeenCalledWith('companies')
    expect(mockSupabaseChain.update).toHaveBeenCalledWith({
      anti_social_check_status: 'none',
      anti_social_check_expires_at: null,
    })
  })

  it('does not reset companies still within expiry', async () => {
    // No expiring companies
    queueResponse({ data: [], error: null })
    // No expired companies
    queueResponse({ data: [], error: null })

    const { POST } = await import('@/app/api/cron/antisocial-check-expiry/route')
    const res = await POST(makeRequest('test-cron-secret'))
    expect(res.status).toBe(200)

    const body = await res.json()
    expect(body.expired).toBe(0)
  })

  it('returns combined results for both notification and expiry', async () => {
    const expiringCompany = {
      id: 'cmp_TEST000000000000000001',
      name: 'まもなく期限切れ',
      anti_social_check_expires_at: new Date(
        Date.now() + 20 * 24 * 60 * 60 * 1000,
      ).toISOString(),
    }
    const expiredCompany = {
      id: 'cmp_TEST000000000000000002',
      name: '既に期限切れ',
      anti_social_check_expires_at: new Date(
        Date.now() - 2 * 24 * 60 * 60 * 1000,
      ).toISOString(),
    }

    // Step 1: Expiring within 30 days
    queueResponse({ data: [expiringCompany], error: null })
    // Step 2: Idempotency check - not notified today
    queueResponse({ data: [], error: null })
    // Step 3: Expired companies
    queueResponse({ data: [expiredCompany], error: null })
    // Step 4: Update expired
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/cron/antisocial-check-expiry/route')
    const res = await POST(makeRequest('test-cron-secret'))
    expect(res.status).toBe(200)

    const body = await res.json()
    expect(body.notified).toBe(1)
    expect(body.expired).toBe(1)
  })
})
