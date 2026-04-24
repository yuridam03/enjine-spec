// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { buildAttributionAggregation } from '@/lib/admin/attribution/transformers'
import type {
  AttributionApplicationRow,
  AttributionSignupLinkRow,
  AttributionTouchRow,
} from '@/lib/admin/attribution/types'

const firstTouchRows: AttributionTouchRow[] = [
  {
    attribution_id: 'attr_ft_u1_primary',
    internal_user_id: 'usr_1',
    touchpoint_type: 'first_touch',
    source_type: 'paid',
    utm_campaign: 'campaign-a',
    search_keyword: 'kitchen',
    attributed_at: '2026-03-01T00:00:00Z',
    landing_page: 'https://example.com/lp-a',
    landing_path: '/lp-a',
  },
  {
    attribution_id: 'attr_ft_u1_duplicate',
    internal_user_id: 'usr_1',
    touchpoint_type: 'first_touch',
    source_type: 'seo',
    utm_campaign: 'campaign-b',
    search_keyword: 'ignored',
    attributed_at: '2026-03-02T00:00:00Z',
    landing_page: 'https://example.com/lp-b',
    landing_path: '/lp-b',
  },
  {
    attribution_id: 'attr_ft_u2',
    internal_user_id: 'usr_2',
    touchpoint_type: 'first_touch',
    source_type: 'seo',
    utm_campaign: 'campaign-a',
    search_keyword: null,
    attributed_at: '2026-03-03T00:00:00Z',
    landing_page: 'https://example.com/lp-c',
    landing_path: '/lp-c',
  },
  {
    attribution_id: 'attr_ft_u3',
    internal_user_id: 'usr_3',
    touchpoint_type: 'first_touch',
    source_type: 'referral',
    utm_campaign: null,
    search_keyword: 'ref-friend',
    attributed_at: '2026-03-04T00:00:00Z',
    landing_page: 'https://example.com/lp-d',
    landing_path: '/lp-d',
  },
]

const latestTouchRows: AttributionTouchRow[] = [
  {
    attribution_id: 'attr_lt_u1',
    internal_user_id: 'usr_1',
    touchpoint_type: 'latest_touch',
    source_type: 'direct',
    utm_campaign: 'campaign-latest',
    search_keyword: 'late',
    attributed_at: '2026-03-05T00:00:00Z',
    landing_page: 'https://example.com/latest',
    landing_path: '/latest',
  },
]

const signupLinks: AttributionSignupLinkRow[] = [
  {
    attribution_id: 'attr_ft_u1_primary',
    internal_user_id: 'usr_1',
    linked_at: '2026-03-10T00:00:00Z',
    link_type: 'signup',
  },
]

describe('buildAttributionAggregation', () => {
  it('uses first touch as the only funnel population and excludes signup-missing users', () => {
    const applications: AttributionApplicationRow[] = [
      {
        application_id: 'app_u1',
        internal_user_id: 'usr_1',
        status: 'approved',
        assigned_user_ids: ['usr_1'],
        created_at: '2026-03-09T00:00:00Z',
        updated_at: '2026-03-11T00:00:00Z',
      },
      {
        application_id: 'app_u2_unassigned',
        internal_user_id: 'usr_2',
        status: 'approved',
        assigned_user_ids: ['usr_other'],
        created_at: '2026-03-09T00:00:00Z',
        updated_at: '2026-03-11T00:00:00Z',
      },
      {
        application_id: 'app_u3_pending',
        internal_user_id: 'usr_3',
        status: 'pending',
        assigned_user_ids: ['usr_3'],
        created_at: '2026-03-09T00:00:00Z',
        updated_at: '2026-03-11T00:00:00Z',
      },
    ]

    const result = buildAttributionAggregation({
      firstTouchRows,
      latestTouchRows,
      signupLinkRows: signupLinks,
      applicationRows: applications,
    })

    expect(result.funnel).toEqual({
      firstTouchUsers: 3,
      signedUpUsers: 1,
      matchedUsers: 1,
      signupConversionRate: 1 / 3,
      matchConversionRate: 1 / 3,
    })

    expect(result.overview.channelBreakdown).toEqual([
      {
        sourceType: 'paid',
        firstTouchUsers: 1,
        signedUpUsers: 1,
        matchedUsers: 1,
        signupConversionRate: 1,
        matchConversionRate: 1,
      },
      {
        sourceType: 'referral',
        firstTouchUsers: 1,
        signedUpUsers: 0,
        matchedUsers: 0,
        signupConversionRate: 0,
        matchConversionRate: 0,
      },
      {
        sourceType: 'seo',
        firstTouchUsers: 1,
        signedUpUsers: 0,
        matchedUsers: 0,
        signupConversionRate: 0,
        matchConversionRate: 0,
      },
    ])

    expect(result.overview.campaignBreakdown).toEqual([
      {
        utmCampaign: 'campaign-a',
        firstTouchUsers: 2,
        signedUpUsers: 1,
        matchedUsers: 1,
        signupConversionRate: 0.5,
        matchConversionRate: 0.5,
      },
    ])

    expect(result.overview.searchKeywordBreakdown).toEqual([
      {
        searchKeyword: 'kitchen',
        firstTouchUsers: 1,
        signedUpUsers: 1,
        matchedUsers: 1,
        signupConversionRate: 1,
        matchConversionRate: 1,
      },
      {
        searchKeyword: 'ref-friend',
        firstTouchUsers: 1,
        signedUpUsers: 0,
        matchedUsers: 0,
        signupConversionRate: 0,
        matchConversionRate: 0,
      },
    ])

    expect(result.journeys).toEqual([
      {
        internal_user_id: 'usr_1',
        firstTouch: {
          attributionId: 'attr_ft_u1_primary',
          sourceType: 'paid',
          utmCampaign: 'campaign-a',
          searchKeyword: 'kitchen',
          attributedAt: '2026-03-01T00:00:00Z',
          landingPage: 'https://example.com/lp-a',
          landingPath: '/lp-a',
        },
        latestTouch: {
          attributionId: 'attr_lt_u1',
          sourceType: 'direct',
          utmCampaign: 'campaign-latest',
          searchKeyword: 'late',
          attributedAt: '2026-03-05T00:00:00Z',
          landingPage: 'https://example.com/latest',
          landingPath: '/latest',
        },
        signupLinkedAt: '2026-03-10T00:00:00Z',
        matchedApplication: {
          applicationId: 'app_u1',
          createdAt: '2026-03-09T00:00:00Z',
          updatedAt: '2026-03-11T00:00:00Z',
        },
      },
      {
        internal_user_id: 'usr_2',
        firstTouch: {
          attributionId: 'attr_ft_u2',
          sourceType: 'seo',
          utmCampaign: 'campaign-a',
          searchKeyword: null,
          attributedAt: '2026-03-03T00:00:00Z',
          landingPage: 'https://example.com/lp-c',
          landingPath: '/lp-c',
        },
        latestTouch: null,
        signupLinkedAt: null,
        matchedApplication: null,
      },
      {
        internal_user_id: 'usr_3',
        firstTouch: {
          attributionId: 'attr_ft_u3',
          sourceType: 'referral',
          utmCampaign: null,
          searchKeyword: 'ref-friend',
          attributedAt: '2026-03-04T00:00:00Z',
          landingPage: 'https://example.com/lp-d',
          landingPath: '/lp-d',
        },
        latestTouch: null,
        signupLinkedAt: null,
        matchedApplication: null,
      },
    ])
  })

  it('picks the first approved application by updated_at, created_at, id ordering', () => {
    const result = buildAttributionAggregation({
      firstTouchRows: [firstTouchRows[0]],
      latestTouchRows: [],
      signupLinkRows: signupLinks,
      applicationRows: [
        {
          application_id: 'app_03',
          internal_user_id: 'usr_1',
          status: 'approved',
          assigned_user_ids: ['usr_1'],
          created_at: '2026-03-08T00:00:00Z',
          updated_at: '2026-03-10T00:00:00Z',
        },
        {
          application_id: 'app_01',
          internal_user_id: 'usr_1',
          status: 'approved',
          assigned_user_ids: ['usr_1'],
          created_at: '2026-03-07T00:00:00Z',
          updated_at: '2026-03-09T00:00:00Z',
        },
        {
          application_id: 'app_02',
          internal_user_id: 'usr_1',
          status: 'approved',
          assigned_user_ids: ['usr_1'],
          created_at: '2026-03-07T00:00:00Z',
          updated_at: '2026-03-09T00:00:00Z',
        },
      ],
    })

    expect(result.journeys[0]?.matchedApplication).toEqual({
      applicationId: 'app_01',
      createdAt: '2026-03-07T00:00:00Z',
      updatedAt: '2026-03-09T00:00:00Z',
    })
    expect(result.funnel.matchedUsers).toBe(1)
  })
})
