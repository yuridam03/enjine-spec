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

describe('admin attribution overview/users routes', () => {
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
          utm_campaign: 'spring',
          search_keyword: 'kitchen',
          attributed_at: '2026-03-10T00:00:00Z',
          landing_page: 'https://example.com/lp',
          landing_path: '/lp',
        },
      ],
      latestTouchRows: [],
      signupLinkRows: [
        {
          attribution_id: 'attr_1',
          internal_user_id: 'usr_1',
          linked_at: '2026-03-11T00:00:00Z',
          link_type: 'signup',
          session_key: 'session-1',
        },
      ],
      applicationRows: [],
    })

    mockBuildAttributionAggregation.mockReturnValue({
      overview: {
        totals: {
          firstTouchUsers: 1,
          signedUpUsers: 1,
          matchedUsers: 0,
          signupConversionRate: 1,
          matchConversionRate: 0,
        },
        channelBreakdown: [],
        campaignBreakdown: [],
        searchKeywordBreakdown: [],
      },
      funnel: {
        firstTouchUsers: 1,
        signedUpUsers: 1,
        matchedUsers: 0,
        signupConversionRate: 1,
        matchConversionRate: 0,
      },
      journeys: [
        {
          internal_user_id: 'usr_1',
          firstTouch: {
            attributionId: 'attr_1',
            sourceType: 'paid',
            utmCampaign: 'spring',
            searchKeyword: 'kitchen',
            attributedAt: '2026-03-10T00:00:00Z',
            landingPage: 'https://example.com/lp',
            landingPath: '/lp',
          },
          latestTouch: null,
          signupLinkedAt: '2026-03-11T00:00:00Z',
          matchedApplication: null,
        },
      ],
    })
  })

  it('returns 401 for unauthenticated overview requests', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)

    const { GET } = await import('@/app/api/admin/attribution/overview/route')
    const response = await GET(makeRequest('/api/admin/attribution/overview'))

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' })
  })

  it('applies default period and explicit filters to overview responses', async () => {
    const { GET } = await import('@/app/api/admin/attribution/overview/route')
    const response = await GET(
      makeRequest(
        '/api/admin/attribution/overview?sourceType=paid&utmCampaign=spring&searchKeyword=kitchen'
      )
    )

    expect(response.status).toBe(200)
    expect(mockFetchAttributionAggregationRows).toHaveBeenCalledWith({
      startDate: '2026-02-17',
      endDate: '2026-03-19',
      sourceTypes: ['paid'],
      utmCampaign: 'spring',
      searchKeyword: 'kitchen',
      matchedOnly: false,
      touchpointType: 'first_touch',
    })

    await expect(response.json()).resolves.toMatchObject({
      overview: {
        totals: {
          firstTouchUsers: 1,
          signedUpUsers: 1,
          matchedUsers: 0,
        },
      },
      funnel: {
        firstTouchUsers: 1,
      },
      meta: {
        isDataReady: true,
        missingPrerequisites: [],
      },
    })
  })

  it('returns users lists/details using only internal_user_id and includes readiness meta', async () => {
    const { GET } = await import('@/app/api/admin/attribution/users/route')
    const response = await GET(
      makeRequest('/api/admin/attribution/users?page=2&limit=1&internal_user_id=usr_1')
    )

    expect(response.status).toBe(200)
    const body = await response.json()

    expect(body.user).toEqual({
      internal_user_id: 'usr_1',
      firstTouch: expect.any(Object),
      latestTouch: null,
      signupLinkedAt: '2026-03-11T00:00:00Z',
      matchedApplication: null,
    })
    expect(body.user.line_user_id).toBeUndefined()
    expect(body.pagination).toEqual({
      page: 2,
      limit: 1,
      total: 1,
      totalPages: 1,
    })
    expect(body.meta).toEqual({
      isDataReady: true,
      missingPrerequisites: [],
    })
  })

  it('treats empty CV-linked datasets as a ready empty state', async () => {
    mockFetchAttributionAggregationRows.mockResolvedValue({
      firstTouchRows: [],
      latestTouchRows: [],
      signupLinkRows: [],
      applicationRows: [],
    })
    mockBuildAttributionAggregation.mockReturnValue({
      overview: {
        totals: {
          firstTouchUsers: 0,
          signedUpUsers: 0,
          matchedUsers: 0,
          signupConversionRate: 0,
          matchConversionRate: 0,
        },
        channelBreakdown: [],
        campaignBreakdown: [],
        searchKeywordBreakdown: [],
      },
      funnel: {
        firstTouchUsers: 0,
        signedUpUsers: 0,
        matchedUsers: 0,
        signupConversionRate: 0,
        matchConversionRate: 0,
      },
      journeys: [],
    })

    const { GET } = await import('@/app/api/admin/attribution/overview/route')
    const response = await GET(makeRequest('/api/admin/attribution/overview'))

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      meta: {
        isDataReady: true,
        missingPrerequisites: [],
      },
    })
  })
})
