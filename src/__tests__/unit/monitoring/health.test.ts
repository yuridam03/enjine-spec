// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mockFrom = vi.fn()
const mockCheckAllFeedsHealth = vi.fn()
const mockBalanceRetrieve = vi.fn()
const mockLogger = {
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
}

let dbResult: { data: unknown; error: unknown } = {
  data: [{ id: 'cmp_TEST' }],
  error: null,
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (...args: unknown[]) => mockFrom(...args),
  }),
}))

vi.mock('@/lib/monitoring/feed-health', () => ({
  checkAllFeedsHealth: (...args: unknown[]) => mockCheckAllFeedsHealth(...args),
}))

vi.mock('@/lib/stripe/client', () => ({
  getStripeClient: () => ({
    balance: {
      retrieve: (...args: unknown[]) => mockBalanceRetrieve(...args),
    },
  }),
}))

vi.mock('@/lib/monitoring', () => ({
  logger: mockLogger,
}))

function createRequest(secret?: string) {
  const headers = new Headers()
  if (secret) {
    headers.set('authorization', `Bearer ${secret}`)
  }

  return new NextRequest('https://enjine.app/api/health', {
    method: 'GET',
    headers,
  })
}

describe('GET /api/health', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubEnv('CRON_SECRET', 'test-cron-secret')
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://enjine.app')

    dbResult = {
      data: [{ id: 'cmp_TEST' }],
      error: null,
    }

    mockFrom.mockImplementation(() => ({
      select: () => ({
        limit: () => Promise.resolve(dbResult),
      }),
    }))

    mockCheckAllFeedsHealth.mockResolvedValue({
      kyujinbox: {
        status: 'ok',
        url: 'https://enjine.app/feed/kyujinbox.xml',
        latencyMs: 10,
        jobCount: 2,
      },
      stanby: {
        status: 'ok',
        url: 'https://enjine.app/feed/stanby.xml',
        latencyMs: 11,
        jobCount: 2,
      },
    })

    mockBalanceRetrieve.mockResolvedValue({ available: [] })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns a minimal response when unauthorized', async () => {
    const { GET } = await import('@/app/api/health/route')
    const response = await GET(createRequest())

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.status).toBe('ok')
    expect(body.checks).toBeUndefined()
    expect(mockCheckAllFeedsHealth).not.toHaveBeenCalled()
  })

  it('returns healthy when detailed checks pass', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', '')

    const { GET } = await import('@/app/api/health/route')
    const response = await GET(createRequest('test-cron-secret'))

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.status).toBe('healthy')
    expect(body.checks.database.status).toBe('ok')
    expect(body.checks.stripe.status).toBe('skipped')
    expect(body.checks.feeds.kyujinbox.status).toBe('ok')
  })

  it('returns degraded when stripe check fails', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_123')
    mockBalanceRetrieve.mockRejectedValue(new Error('Stripe unavailable'))

    const { GET } = await import('@/app/api/health/route')
    const response = await GET(createRequest('test-cron-secret'))

    const body = await response.json()
    expect(body.status).toBe('degraded')
    expect(body.checks.stripe.status).toBe('degraded')
    expect(body.checks.stripe.error).toBe('Stripe unavailable')
    expect(mockLogger.warn).toHaveBeenCalled()
  })

  it('returns unhealthy when database check fails', async () => {
    dbResult = {
      data: null,
      error: { message: 'DB unavailable' },
    }
    vi.stubEnv('STRIPE_SECRET_KEY', '')

    const { GET } = await import('@/app/api/health/route')
    const response = await GET(createRequest('test-cron-secret'))

    const body = await response.json()
    expect(body.status).toBe('unhealthy')
    expect(body.checks.database.status).toBe('unhealthy')
    expect(body.checks.database.error).toBe('DB unavailable')
    expect(mockLogger.error).toHaveBeenCalled()
  })
})
