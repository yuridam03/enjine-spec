/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  __getRateLimitStoreSize,
  __resetRateLimitStore,
  apiRateLimit,
  checkRateLimit,
  getClientIp,
} from '@/lib/auth/rate-limit'

function makeRequest(
  pathname: string,
  init?: {
    method?: string
    headers?: Record<string, string>
  },
) {
  return {
    method: init?.method ?? 'GET',
    headers: new Headers(init?.headers),
    nextUrl: { pathname },
  } as const
}

describe('Rate Limit', () => {
  let now = 0

  beforeEach(() => {
    now = 1_700_000_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    vi.spyOn(Math, 'random').mockReturnValue(1)
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    __resetRateLimitStore()
  })

  it('should allow requests within the limit', async () => {
    for (let i = 0; i < 10; i++) {
      expect(checkRateLimit('192.168.1.1')).toBe(true)
    }
  })

  it('should block requests exceeding the limit', async () => {
    // Use up the 10 request limit
    for (let i = 0; i < 10; i++) {
      expect(checkRateLimit('192.168.1.2')).toBe(true)
    }
    // 11th request should be blocked
    expect(checkRateLimit('192.168.1.2')).toBe(false)
  })

  it('should reset counter after window expires', async () => {
    // Use up the limit
    for (let i = 0; i < 10; i++) {
      checkRateLimit('192.168.1.3')
    }
    expect(checkRateLimit('192.168.1.3')).toBe(false)

    // Advance time past the window (60 seconds)
    now += 61000

    // Should be allowed again
    expect(checkRateLimit('192.168.1.3')).toBe(true)
  })

  it('should track different IPs independently', async () => {
    for (let i = 0; i < 10; i++) {
      checkRateLimit('192.168.1.4')
    }
    expect(checkRateLimit('192.168.1.4')).toBe(false)
    // Different IP should still be allowed
    expect(checkRateLimit('192.168.1.5')).toBe(true)
  })

  it('should support custom maxRequests and windowMs', async () => {
    for (let i = 0; i < 5; i++) {
      expect(checkRateLimit('192.168.1.6', 5, 30000)).toBe(true)
    }
    expect(checkRateLimit('192.168.1.6', 5, 30000)).toBe(false)

    now += 31000
    expect(checkRateLimit('192.168.1.6', 5, 30000)).toBe(true)
  })

  it('prefers x-real-ip over a spoofable x-forwarded-for chain', async () => {
    const request = makeRequest('/api/projects', {
      headers: {
        'x-forwarded-for': '203.0.113.10, 10.0.0.1',
        'x-real-ip': '198.51.100.9',
      },
    })

    expect(getClientIp(request as never)).toBe('198.51.100.9')
  })

  it('falls back to the last forwarded hop when x-real-ip is unavailable', async () => {
    const request = makeRequest('/api/projects', {
      headers: {
        'x-forwarded-for': '203.0.113.10, 198.51.100.9',
      },
    })

    expect(getClientIp(request as never)).toBe('198.51.100.9')
  })

  it('returns a 429 response with Retry-After when API rate limit is exceeded', async () => {
    const request = makeRequest('/api/projects', {
      method: 'POST',
      headers: {
        'x-forwarded-for': '203.0.113.11',
      },
    })

    expect(apiRateLimit(request as never, { keyPrefix: 'test', maxRequests: 1, windowMs: 60000 })).toBeNull()

    const response = apiRateLimit(request as never, { keyPrefix: 'test', maxRequests: 1, windowMs: 60000 })

    expect(response?.status).toBe(429)
    expect(response?.headers.get('Retry-After')).toBe('60')
  })

  it('normalizes dynamic route ids into the same rate-limit bucket', async () => {
    const firstRequest = makeRequest('/api/admin/companies/cmp_7Mc6sQvY8wL1nPgW4jH0Za/approve', {
      method: 'POST',
      headers: {
        'x-forwarded-for': '203.0.113.12',
      },
    })
    const secondRequest = makeRequest('/api/admin/companies/cmp_8Nc7tRwZ9xM2oQhX5kJ1Yb/approve', {
      method: 'POST',
      headers: {
        'x-forwarded-for': '203.0.113.12',
      },
    })

    expect(
      apiRateLimit(firstRequest as never, { keyPrefix: 'test', maxRequests: 1, windowMs: 60000 })
    ).toBeNull()

    const response = apiRateLimit(secondRequest as never, {
      keyPrefix: 'test',
      maxRequests: 1,
      windowMs: 60000,
    })

    expect(response?.status).toBe(429)
  })

  it('evicts the oldest keys when the store exceeds the max entry cap', async () => {
    __resetRateLimitStore()

    for (let i = 0; i < 10001; i++) {
      expect(checkRateLimit(`ip-${i}`)).toBe(true)
    }

    expect(__getRateLimitStoreSize()).toBeLessThanOrEqual(10000)
  })
})
