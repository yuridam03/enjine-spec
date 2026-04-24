import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AttributionTracker } from '@/components/attribution/AttributionTracker'
import { buildAttributionPayload, parseAttributionCookie, serializeAttributionCookie } from '@/lib/attribution'

const navigationState = {
  pathname: '/',
  searchParams: new URLSearchParams(),
}

vi.mock('next/navigation', () => ({
  usePathname: () => navigationState.pathname,
  useSearchParams: () => navigationState.searchParams,
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

describe('AttributionTracker', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    navigationState.pathname = '/'
    navigationState.searchParams = new URLSearchParams()
    document.cookie = 'attribution_id=; Max-Age=0; path=/'
    window.history.replaceState({}, '', '/')
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn(() => '550e8400-e29b-41d4-a716-446655440000'),
    })
  })

  it('creates a snapshot cookie on the initial tracked visit without posting attribution', async () => {
    navigationState.pathname = '/auth/register'
    navigationState.searchParams = new URLSearchParams('utm_source=google&utm_medium=cpc&ref=REF123')
    window.history.replaceState(
      {},
      '',
      '/auth/register?utm_source=google&utm_medium=cpc&ref=REF123'
    )
    Object.defineProperty(document, 'referrer', {
      configurable: true,
      value: 'https://www.google.com/search?q=%E5%BB%BA%E8%A8%AD',
    })

    render(<AttributionTracker />)

    await waitFor(() => {
      expect(document.cookie).toContain('attribution_id=')
    })

    const parsedCookie = parseAttributionCookie(
      document.cookie
        .split(';')
        .map((pair) => pair.trim())
        .find((pair) => pair.startsWith('attribution_id='))
        ?.slice('attribution_id='.length) ?? null
    )

    expect(parsedCookie.request).toMatchObject({
      sessionKey: '550e8400-e29b-41d4-a716-446655440000',
      landingPath: '/auth/register',
      referralCode: 'REF123',
      sourceType: 'referral',
      searchKeyword: '建設',
      touchpointCandidate: 'first_touch',
    })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('preserves the original landing snapshot across revisits', async () => {
    document.cookie = `attribution_id=${serializeAttributionCookie(
      buildAttributionPayload({
        sessionKey: 'existing-session-key',
        currentUrl: 'https://kensetsu-engine.jp/auth/register?utm_source=google',
        referrer: 'https://www.google.com/search?q=%E5%BB%BA%E8%A8%AD',
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
        now: new Date('2026-03-19T00:00:00.000Z'),
      })
    )}; path=/`
    navigationState.pathname = '/auth/login'
    navigationState.searchParams = new URLSearchParams('utm_source=meta')
    window.history.replaceState({}, '', '/auth/login?utm_source=meta')
    Object.defineProperty(document, 'referrer', {
      configurable: true,
      value: '',
    })

    render(<AttributionTracker />)

    await waitFor(() => {
      expect(document.cookie).toContain('attribution_id=')
    })

    const parsedCookie = parseAttributionCookie(
      document.cookie
        .split(';')
        .map((pair) => pair.trim())
        .find((pair) => pair.startsWith('attribution_id='))
        ?.slice('attribution_id='.length) ?? null
    )

    expect(parsedCookie.request).toMatchObject({
      sessionKey: 'existing-session-key',
      landingPath: '/auth/register',
      utmSource: 'google',
      sourceType: 'paid',
    })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('skips admin and protected routes', async () => {
    navigationState.pathname = '/admin/companies'
    window.history.replaceState({}, '', '/admin/companies')

    render(<AttributionTracker />)

    await waitFor(() => {
      expect(mockFetch).not.toHaveBeenCalled()
    })
    expect(document.cookie).not.toContain('attribution_id=')
  })

  it('does not rely on Node base64url Buffer support in the browser', async () => {
    navigationState.pathname = '/auth/register'
    window.history.replaceState({}, '', '/auth/register')

    const originalBuffer = globalThis.Buffer
    vi.stubGlobal('Buffer', {
      from(value: string, encoding?: string) {
        if (encoding === 'base64url' || encoding === 'utf8') {
          throw new TypeError('Unknown encoding: base64url')
        }
        return originalBuffer.from(value, encoding as BufferEncoding | undefined)
      },
    })

    try {
      render(<AttributionTracker />)

      await waitFor(() => {
        expect(document.cookie).toContain('attribution_id=')
      })

      const cookieValue =
        document.cookie
          .split(';')
          .map((pair) => pair.trim())
          .find((pair) => pair.startsWith('attribution_id='))
          ?.slice('attribution_id='.length) ?? null

      expect(parseAttributionCookie(cookieValue).request?.landingPath).toBe('/auth/register')
    } finally {
      vi.stubGlobal('Buffer', originalBuffer)
    }
  })
})
