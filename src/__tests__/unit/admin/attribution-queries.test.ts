// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(),
}))

import { fetchAttributionAggregationRows } from '@/lib/admin/attribution/queries'
import { createAdminClient } from '@/lib/supabase/admin'

type QueryResult = { data: unknown; error: unknown }
type Operation = {
  table: string
  method: string
  column?: string
  value?: unknown
}

const queuedResults: Record<string, QueryResult[]> = {
  attributions: [],
  attribution_user_links: [],
  applications: [],
}
const operations: Operation[] = []

function dequeue(table: string): QueryResult {
  return queuedResults[table]?.shift() ?? { data: [], error: null }
}

function makeTableChain(table: string) {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn((column: string, value: unknown) => {
      operations.push({ table, method: 'eq', column, value })
      return chain
    }),
    in: vi.fn((column: string, value: unknown) => {
      operations.push({ table, method: 'in', column, value })
      return chain
    }),
    gte: vi.fn((column: string, value: unknown) => {
      operations.push({ table, method: 'gte', column, value })
      return chain
    }),
    lte: vi.fn((column: string, value: unknown) => {
      operations.push({ table, method: 'lte', column, value })
      return chain
    }),
    order: vi.fn((column: string, value: unknown) => {
      operations.push({ table, method: 'order', column, value })
      return chain
    }),
    then: (
      resolve: (value: QueryResult) => unknown,
      reject?: (reason: unknown) => unknown
    ) => Promise.resolve(dequeue(table)).then(resolve, reject),
  }

  return chain
}

function makeClient() {
  return {
    from: vi.fn((table: string) => makeTableChain(table)),
  }
}

describe('fetchAttributionAggregationRows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    queuedResults.attributions = []
    queuedResults.attribution_user_links = []
    queuedResults.applications = []
    operations.length = 0
    ;(createAdminClient as ReturnType<typeof vi.fn>).mockImplementation(() => makeClient())
  })

  it('filters every row set down to matched users when matchedOnly is enabled', async () => {
    queuedResults.attribution_user_links.push({
      data: [
        {
          attribution_id: 'attr_signup_1',
          user_id: 'usr_1',
          linked_at: '2026-03-10T00:00:00Z',
          link_type: 'signup',
          attributions: { session_key: 'session-1' },
        },
        {
          attribution_id: 'attr_signup_2',
          user_id: 'usr_2',
          linked_at: '2026-03-11T00:00:00Z',
          link_type: 'signup',
          attributions: { session_key: 'session-2' },
        },
      ],
      error: null,
    })
    queuedResults.attributions.push(
      {
        data: [
          {
            id: 'attr_ft_1',
            session_key: 'session-1',
            touchpoint_type: 'first_touch',
            source_type: 'paid',
            utm_campaign: 'campaign-1',
            search_keyword: 'kitchen',
            attributed_at: '2026-03-01T00:00:00Z',
            landing_page: 'https://example.com/1',
            landing_path: '/1',
          },
          {
            id: 'attr_ft_2',
            session_key: 'session-2',
            touchpoint_type: 'first_touch',
            source_type: 'seo',
            utm_campaign: 'campaign-2',
            search_keyword: 'roof',
            attributed_at: '2026-03-02T00:00:00Z',
            landing_page: 'https://example.com/2',
            landing_path: '/2',
          },
        ],
        error: null,
      },
      {
        data: [
          {
            id: 'attr_lt_1',
            session_key: 'session-1',
            touchpoint_type: 'latest_touch',
            source_type: 'direct',
            utm_campaign: null,
            search_keyword: null,
            attributed_at: '2026-03-03T00:00:00Z',
            landing_page: 'https://example.com/3',
            landing_path: '/3',
          },
          {
            id: 'attr_lt_2',
            session_key: 'session-2',
            touchpoint_type: 'latest_touch',
            source_type: 'referral',
            utm_campaign: null,
            search_keyword: null,
            attributed_at: '2026-03-04T00:00:00Z',
            landing_page: 'https://example.com/4',
            landing_path: '/4',
          },
        ],
        error: null,
      }
    )
    queuedResults.applications.push({
      data: [
        {
          id: 'app_1',
          assigned_user_ids: ['usr_1'],
          status: 'approved',
          created_at: '2026-03-12T00:00:00Z',
          updated_at: '2026-03-13T00:00:00Z',
        },
      ],
      error: null,
    })

    const result = await fetchAttributionAggregationRows({
      startDate: null,
      endDate: null,
      sourceTypes: [],
      utmCampaign: null,
      searchKeyword: null,
      matchedOnly: true,
      touchpointType: 'first_touch',
    })

    expect(result.firstTouchRows.map((row) => row.internal_user_id)).toEqual(['usr_1'])
    expect(result.latestTouchRows.map((row) => row.internal_user_id)).toEqual(['usr_1'])
    expect(result.signupLinkRows.map((row) => row.internal_user_id)).toEqual(['usr_1'])
    expect(result.applicationRows.map((row) => row.internal_user_id)).toEqual(['usr_1'])
  })

  it('expands date-only endDate filters to the end of the day', async () => {
    queuedResults.attribution_user_links.push({
      data: [
        {
          attribution_id: 'attr_signup_1',
          user_id: 'usr_1',
          linked_at: '2026-03-10T00:00:00Z',
          link_type: 'signup',
          attributions: { session_key: 'session-1' },
        },
      ],
      error: null,
    })
    queuedResults.attributions.push({ data: [], error: null }, { data: [], error: null })
    queuedResults.applications.push({ data: [], error: null })

    await fetchAttributionAggregationRows({
      startDate: null,
      endDate: '2026-03-31',
      sourceTypes: [],
      utmCampaign: null,
      searchKeyword: null,
      matchedOnly: false,
      touchpointType: 'first_touch',
    })

    expect(
      operations.filter(
        (operation) =>
          operation.table === 'attributions' &&
          operation.method === 'lte' &&
          operation.column === 'attributed_at'
      )
    ).toEqual([
      {
        table: 'attributions',
        method: 'lte',
        column: 'attributed_at',
        value: '2026-03-31T23:59:59.999Z',
      },
      {
        table: 'attributions',
        method: 'lte',
        column: 'attributed_at',
        value: '2026-03-31T23:59:59.999Z',
      },
    ])
  })
})
