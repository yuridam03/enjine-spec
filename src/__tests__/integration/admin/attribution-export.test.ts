// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGetCurrentAdmin = vi.fn()
const mockFetchAttributionAggregationRows = vi.fn()
const mockBuildAttributionAggregation = vi.fn()

vi.mock('@/lib/auth/admin-session', () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
}))

vi.mock('@/lib/admin/attribution/queries', () => ({
  fetchAttributionAggregationRows: (filters: unknown) => mockFetchAttributionAggregationRows(filters),
}))

vi.mock('@/lib/admin/attribution/transformers', () => ({
  buildAttributionAggregation: (rows: unknown) => mockBuildAttributionAggregation(rows),
}))

function makeRequest(path: string) {
  return new NextRequest(new URL(path, 'http://localhost:3000'))
}

describe('admin attribution export route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-19T00:00:00.000Z'))

    mockGetCurrentAdmin.mockResolvedValue({
      admin_id: 'adm_TEST000000000000000001',
      email: 'admin@example.com',
      admin_role: 'super_admin',
      iat: 1,
      exp: 2,
    })

    mockFetchAttributionAggregationRows.mockResolvedValue({
      firstTouchRows: [
        {
          attribution_id: 'attr_1',
          internal_user_id: 'usr_1',
          touchpoint_type: 'first_touch',
          source_type: 'paid',
          utm_campaign: '=spring',
          search_keyword: '+danger',
          attributed_at: '2026-03-10T00:00:00Z',
          landing_page: '@https://example.com/lp',
          landing_path: '/lp',
        },
      ],
      latestTouchRows: [],
      signupLinkRows: [],
      applicationRows: [],
    })

    mockBuildAttributionAggregation.mockReturnValue({
      overview: {
        totals: {
          firstTouchUsers: 1,
          signedUpUsers: 0,
          matchedUsers: 0,
          signupConversionRate: 0,
          matchConversionRate: 0,
        },
        channelBreakdown: [
          {
            sourceType: 'paid',
            firstTouchUsers: 1,
            signedUpUsers: 0,
            matchedUsers: 0,
            signupConversionRate: 0,
            matchConversionRate: 0,
          },
        ],
        campaignBreakdown: [
          {
            utmCampaign: '=spring',
            firstTouchUsers: 1,
            signedUpUsers: 0,
            matchedUsers: 0,
            signupConversionRate: 0,
            matchConversionRate: 0,
          },
        ],
        searchKeywordBreakdown: [
          {
            searchKeyword: '+danger',
            firstTouchUsers: 1,
            signedUpUsers: 0,
            matchedUsers: 0,
            signupConversionRate: 0,
            matchConversionRate: 0,
          },
        ],
      },
      funnel: {
        firstTouchUsers: 1,
        signedUpUsers: 0,
        matchedUsers: 0,
        signupConversionRate: 0,
        matchConversionRate: 0,
      },
      journeys: [
        {
          internal_user_id: 'usr_1',
          firstTouch: {
            attributionId: 'attr_1',
            sourceType: 'paid',
            utmCampaign: '=spring',
            searchKeyword: '+danger',
            attributedAt: '2026-03-10T00:00:00Z',
            landingPage: '@https://example.com/lp',
            landingPath: '/lp',
          },
          latestTouch: null,
          signupLinkedAt: null,
          matchedApplication: null,
        },
      ],
    })
  })

  it('returns 401 for unauthenticated export requests', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)

    const { GET } = await import('@/app/api/admin/attribution/export/route')
    const response = await GET(makeRequest('/api/admin/attribution/export?format=json'))

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' })
  })

  it('returns JSON export with nested overview, breakdowns, users, and meta', async () => {
    const { GET } = await import('@/app/api/admin/attribution/export/route')
    const response = await GET(makeRequest('/api/admin/attribution/export?format=json'))

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      overview: {
        totals: {
          firstTouchUsers: 1,
        },
      },
      breakdowns: {
        channel: [
          {
            sourceType: 'paid',
          },
        ],
        campaign: [
          {
            utmCampaign: '=spring',
          },
        ],
        searchKeyword: [
          {
            searchKeyword: '+danger',
          },
        ],
      },
      users: [
        {
          internal_user_id: 'usr_1',
        },
      ],
      meta: {
        isDataReady: false,
        missingPrerequisites: ['signup_linking'],
      },
    })
  })

  it('returns CSV with stable headers and escapes formula-like leading characters', async () => {
    const { GET } = await import('@/app/api/admin/attribution/export/route')
    const response = await GET(makeRequest('/api/admin/attribution/export?format=csv'))

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/csv')
    expect(response.headers.get('content-disposition')).toContain('attachment; filename=')

    const body = await response.text()
    expect(body).toContain(
      'internal_user_id,first_touch_attribution_id,first_touch_source_type,first_touch_utm_campaign'
    )
    expect(body).toContain("usr_1,attr_1,paid,'=spring,'+danger,2026-03-10T00:00:00Z,'@https://example.com/lp,/lp")
    expect(body).not.toContain('line_user_id')
  })
})
