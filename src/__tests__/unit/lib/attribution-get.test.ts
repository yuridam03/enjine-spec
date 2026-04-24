import { describe, expect, it } from 'vitest'

import { formatAttributionDetailResponse } from '@/lib/attribution'

describe('formatAttributionDetailResponse', () => {
  it('maps attribution rows into the admin response DTO and sorts links by linked_at ascending', () => {
    const response = formatAttributionDetailResponse(
      {
        id: 'attr_ABCDEFGHIJKLMNOPQRSTUV',
        session_key: 'session-1',
        landing_page: 'https://kensetsu-engine.jp/auth/register?utm_source=google',
        landing_path: '/auth/register',
        source_type: 'paid',
        touchpoint_type: 'latest_touch',
        referral_code: null,
        referrer_url: 'https://www.google.com/search?q=enjine',
        referrer_domain: 'www.google.com',
        search_keyword: 'enjine',
        utm_source: 'google',
        utm_medium: 'cpc',
        utm_campaign: null,
        utm_term: null,
        utm_content: null,
        click_id: 'gclid-123',
        attributed_at: '2026-03-19T00:00:00.000Z',
        user_agent: null,
        device_type: null,
        browser_name: null,
        os_name: null,
        created_at: '2026-03-19T00:00:01.000Z',
        updated_at: '2026-03-19T00:00:02.000Z',
      },
      [
        {
          id: 'atul_ZYXWVUTSRQPONMLKJIHGFE',
          attribution_id: 'attr_ABCDEFGHIJKLMNOPQRSTUV',
          user_id: 'usr_ZYXWVUTSRQPONMLKJIHGFE',
          link_type: 'login',
          linked_at: '2026-03-19T00:00:05.000Z',
          created_at: '2026-03-19T00:00:05.000Z',
        },
        {
          id: 'atul_ABCDEFGHIJKLMNOPQRSTUV',
          attribution_id: 'attr_ABCDEFGHIJKLMNOPQRSTUV',
          user_id: 'usr_ABCDEFGHIJKLMNOPQRSTUV',
          link_type: 'signup',
          linked_at: '2026-03-19T00:00:03.000Z',
          created_at: '2026-03-19T00:00:03.000Z',
        },
      ]
    )

    expect(response).toEqual({
      attribution: {
        id: 'attr_ABCDEFGHIJKLMNOPQRSTUV',
        sessionKey: 'session-1',
        landingPage: 'https://kensetsu-engine.jp/auth/register?utm_source=google',
        landingPath: '/auth/register',
        sourceType: 'paid',
        touchpointType: 'latest_touch',
        referralCode: null,
        referrerUrl: 'https://www.google.com/search?q=enjine',
        referrerDomain: 'www.google.com',
        searchKeyword: 'enjine',
        utmSource: 'google',
        utmMedium: 'cpc',
        utmCampaign: null,
        utmTerm: null,
        utmContent: null,
        clickId: 'gclid-123',
        attributedAt: '2026-03-19T00:00:00.000Z',
        userAgent: null,
        deviceType: null,
        browserName: null,
        osName: null,
        createdAt: '2026-03-19T00:00:01.000Z',
        updatedAt: '2026-03-19T00:00:02.000Z',
      },
      userLinks: [
        {
          userId: 'usr_ABCDEFGHIJKLMNOPQRSTUV',
          linkType: 'signup',
          linkedAt: '2026-03-19T00:00:03.000Z',
        },
        {
          userId: 'usr_ZYXWVUTSRQPONMLKJIHGFE',
          linkType: 'login',
          linkedAt: '2026-03-19T00:00:05.000Z',
        },
      ],
    })
  })
})
