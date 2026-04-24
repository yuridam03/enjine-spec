import { describe, expect, it } from 'vitest'

import {
  ATTRIBUTION_COOKIE_MAX_AGE_SECONDS,
  ATTRIBUTION_COOKIE_NAME,
  buildAttributionPayload,
  extractSearchKeyword,
  isSameAttributionSnapshot,
  normalizeAttributionRequest,
  parseAttributionCookie,
  resolveSourceType,
  serializeAttributionCookie,
  shouldTrackPath,
  toAttributionInsert,
} from '@/lib/attribution'

describe('attribution helpers', () => {
  it('builds referral payloads with click id priority and cookie session mapping', () => {
    const payload = buildAttributionPayload({
      sessionKey: '550e8400-e29b-41d4-a716-446655440000',
      currentUrl:
        'https://kensetsu-engine.jp/auth/register?utm_source=google&utm_medium=cpc&gclid=gclid-1&fbclid=fbclid-2&ref=REF123',
      referrer: 'https://www.google.com/search?q=%E5%BB%BA%E8%A8%AD+%E5%86%86%E9%99%A3',
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
    })

    expect(payload).toMatchObject({
      sessionKey: '550e8400-e29b-41d4-a716-446655440000',
      landingPage:
        'https://kensetsu-engine.jp/auth/register?utm_source=google&utm_medium=cpc&gclid=gclid-1&fbclid=fbclid-2&ref=REF123',
      landingPath: '/auth/register',
      referralCode: 'REF123',
      utmSource: 'google',
      utmMedium: 'cpc',
      clickId: 'gclid-1',
      referrerDomain: 'www.google.com',
      searchKeyword: '建設 円陣',
      sourceType: 'referral',
      touchpointCandidate: 'first_touch',
      browserName: 'Chrome',
      osName: 'macOS',
      deviceType: 'desktop',
    })
  })

  it('classifies seo, paid, direct, and unknown sources conservatively', () => {
    expect(
      resolveSourceType({
        referralCode: null,
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        clickId: null,
        referrerDomain: 'www.google.com',
        searchKeyword: '建設業',
      })
    ).toBe('seo')

    expect(
      resolveSourceType({
        referralCode: null,
        utmSource: 'meta',
        utmMedium: null,
        utmCampaign: null,
        clickId: null,
        referrerDomain: null,
        searchKeyword: null,
      })
    ).toBe('paid')

    expect(
      resolveSourceType({
        referralCode: null,
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        clickId: null,
        referrerDomain: null,
        searchKeyword: null,
      })
    ).toBe('direct')

    expect(
      resolveSourceType({
        referralCode: null,
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        clickId: null,
        referrerDomain: 'example.com',
        searchKeyword: null,
      })
    ).toBe('unknown')
  })

  it('extracts search keywords only from known engines', () => {
    expect(extractSearchKeyword('https://search.yahoo.co.jp/search?p=%E5%BB%BA%E8%A8%AD%E6%A5%AD')).toBe('建設業')
    expect(extractSearchKeyword('https://www.bing.com/search?q=referral+tracking')).toBe('referral tracking')
    expect(extractSearchKeyword('https://example.com/?q=ignored')).toBeNull()
    expect(extractSearchKeyword(null)).toBeNull()
  })

  it('tracks only public and auth routes', () => {
    expect(shouldTrackPath('/')).toBe(true)
    expect(shouldTrackPath('/companies')).toBe(true)
    expect(shouldTrackPath('/auth/login')).toBe(true)
    expect(shouldTrackPath('/admin/companies')).toBe(false)
    expect(shouldTrackPath('/projects')).toBe(false)
    expect(shouldTrackPath('/api/attributions')).toBe(false)
    expect(shouldTrackPath('/favicon.ico')).toBe(false)
  })

  it('exposes stable attribution cookie defaults', () => {
    expect(ATTRIBUTION_COOKIE_NAME).toBe('attribution_id')
    expect(ATTRIBUTION_COOKIE_MAX_AGE_SECONDS).toBe(60 * 60 * 24 * 90)
  })

  it('round-trips encoded attribution snapshot cookies and preserves legacy session-only cookies', () => {
    const request = buildAttributionPayload({
      sessionKey: '550e8400-e29b-41d4-a716-446655440000',
      currentUrl: 'https://kensetsu-engine.jp/auth/register?utm_source=google&utm_medium=cpc',
      referrer: 'https://www.google.com/search?q=%E5%BB%BA%E8%A8%AD',
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
      now: new Date('2026-03-28T00:00:00.000Z'),
    })

    const cookieValue = serializeAttributionCookie(request)

    expect(parseAttributionCookie(cookieValue)).toEqual({
      sessionKey: '550e8400-e29b-41d4-a716-446655440000',
      request,
    })
    expect(parseAttributionCookie('legacy-session-key')).toEqual({
      sessionKey: 'legacy-session-key',
      request: null,
    })
    expect(parseAttributionCookie('')).toEqual({
      sessionKey: null,
      request: null,
    })
  })

  it('keeps encoded attribution cookies within browser-safe limits for long URLs', () => {
    const request = buildAttributionPayload({
      sessionKey: 'session-1',
      currentUrl: `https://kensetsu-engine.jp/auth/register?utm_source=google&utm_medium=cpc&utm_campaign=${'x'.repeat(1400)}`,
      referrer: `https://www.google.com/search?q=%E5%BB%BA%E8%A8%AD&context=${'y'.repeat(1800)}`,
      userAgent: `Mozilla/5.0 ${'z'.repeat(800)}`,
      now: new Date('2026-03-28T00:00:00.000Z'),
    })

    const cookieValue = serializeAttributionCookie(request)
    const parsed = parseAttributionCookie(cookieValue)

    expect(cookieValue.length).toBeLessThan(4096)
    expect(parsed.request).toMatchObject({
      sessionKey: 'session-1',
      landingPath: '/auth/register',
      utmSource: 'google',
      utmMedium: 'cpc',
      sourceType: 'paid',
    })
    expect(parsed.request?.referrerDomain).toBe('www.google.com')
  })

  it('normalizes request payloads and prefers header-derived user agent data', () => {
    const normalized = normalizeAttributionRequest(
      {
        sessionKey: '  session-1  ',
        landingPage: 'https://kensetsu-engine.jp/auth/register?utm_source=google',
        landingPath: ' /auth/register ',
        sourceType: 'paid',
        attributedAt: '2026-03-19T12:00:00+09:00',
        userAgent: 'ignored-body-agent',
      },
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    )

    expect(normalized).toMatchObject({
      sessionKey: 'session-1',
      landingPath: '/auth/register',
      sourceType: 'paid',
      touchpointCandidate: 'first_touch',
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      deviceType: 'mobile',
      browserName: 'Safari',
      osName: 'iOS',
    })
    expect(normalized?.attributedAt).toBe('2026-03-19T03:00:00.000Z')
  })

  it('rejects invalid and overlong request values', () => {
    expect(
      normalizeAttributionRequest({
        sessionKey: 'session-1',
        landingPage: 'notaurl',
        sourceType: 'direct',
      })
    ).toBeNull()

    expect(
      normalizeAttributionRequest({
        sessionKey: 's'.repeat(129),
        landingPage: 'https://kensetsu-engine.jp/',
        sourceType: 'direct',
      })
    ).toBeNull()
  })

  it('maps request payloads into touchpoint inserts and compares snapshots by tracked fields', () => {
    const request = normalizeAttributionRequest(
      {
        sessionKey: 'session-1',
        landingPage: 'https://kensetsu-engine.jp/auth/register?utm_source=google',
        landingPath: '/auth/register',
        sourceType: 'paid',
        utmSource: 'google',
      },
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'
    )

    expect(request).not.toBeNull()
    const insert = toAttributionInsert(request!, 'latest_touch')

    expect(insert).toMatchObject({
      session_key: 'session-1',
      landing_page: 'https://kensetsu-engine.jp/auth/register?utm_source=google',
      touchpoint_type: 'latest_touch',
      utm_source: 'google',
      browser_name: 'Chrome',
    })

    expect(
      isSameAttributionSnapshot(
        {
          id: 'attr_1',
          session_key: 'session-1',
          landing_page: 'https://kensetsu-engine.jp/auth/register?utm_source=google',
          landing_path: '/auth/register',
          source_type: 'paid',
          touchpoint_type: 'latest_touch',
          referral_code: null,
          referrer_url: null,
          referrer_domain: null,
          search_keyword: null,
          utm_source: 'google',
          utm_medium: null,
          utm_campaign: null,
          utm_term: null,
          utm_content: null,
          click_id: null,
          attributed_at: '2026-03-19T00:00:00.000Z',
          user_agent:
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
          device_type: 'desktop',
          browser_name: 'Chrome',
          os_name: 'macOS',
          created_at: '2026-03-19T00:00:00.000Z',
          updated_at: '2026-03-19T00:00:00.000Z',
        },
        insert,
      )
    ).toBe(true)
  })
})
