/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type QueryResult = { data: unknown; error: unknown }

function createSupabaseMock() {
  const operations: Array<{ table: string; type: string; args: unknown[] }> = []
  const queryResults: QueryResult[] = []

  function nextQueryResult() {
    return queryResults.shift() ?? { data: null, error: null }
  }

  function createChain(table: string) {
    const chain = {
      select: (...args: unknown[]) => {
        operations.push({ table, type: 'select', args })
        return chain
      },
      eq: (...args: unknown[]) => {
        operations.push({ table, type: 'eq', args })
        return chain
      },
      order: (...args: unknown[]) => {
        operations.push({ table, type: 'order', args })
        return chain
      },
      limit: (...args: unknown[]) => {
        operations.push({ table, type: 'limit', args })
        return chain
      },
      maybeSingle: async () => {
        operations.push({ table, type: 'maybeSingle', args: [] })
        return nextQueryResult()
      },
      insert: async (...args: unknown[]) => {
        operations.push({ table, type: 'insert', args })
        return nextQueryResult()
      },
    }

    return chain
  }

  return {
    from: vi.fn((table: string) => createChain(table)),
    operations,
    setQueryResults(results: QueryResult[]) {
      queryResults.splice(0, queryResults.length, ...results)
    },
    reset() {
      operations.splice(0, operations.length)
      queryResults.splice(0, queryResults.length)
      this.from.mockClear()
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
  }),
}))

function createCookieStore(value?: string) {
  return {
    get: vi.fn((name: string) => {
      if (name !== 'attribution_id' || !value) {
        return undefined
      }

      return { name, value }
    }),
  }
}

describe('linkSignupAttribution', () => {
  beforeEach(() => {
    supabaseMock.reset()
  })

  it('returns noop without touching the database when the attribution cookie is missing', async () => {
    const { linkSignupAttribution } = await import('@/lib/attribution/registration-link')

    const result = await linkSignupAttribution({
      cookieStore: createCookieStore(),
      userId: 'usr_1',
    })

    expect(result).toEqual({
      status: 'noop',
      linkedAttributionId: null,
      shouldClearCookie: false,
      errorForLog: null,
    })
    expect(supabaseMock.from).not.toHaveBeenCalled()
  })

  it('short-circuits to noop when a signup link already exists for the user', async () => {
    supabaseMock.setQueryResults([
      {
        data: { attribution_id: 'attr_existing' },
        error: null,
      },
    ])

    const { linkSignupAttribution } = await import('@/lib/attribution/registration-link')
    const result = await linkSignupAttribution({
      cookieStore: createCookieStore('session-1'),
      userId: 'usr_1',
    })

    expect(result).toEqual({
      status: 'noop',
      linkedAttributionId: null,
      shouldClearCookie: true,
      errorForLog: null,
    })
    expect(
      supabaseMock.operations.map((operation) => `${operation.table}:${operation.type}`)
    ).toEqual([
      'attribution_user_links:select',
      'attribution_user_links:eq',
      'attribution_user_links:eq',
      'attribution_user_links:maybeSingle',
    ])
  })

  it('links the latest_touch attribution before considering first_touch', async () => {
    supabaseMock.setQueryResults([
      { data: null, error: null },
      { data: { id: 'attr_latest' }, error: null },
      { data: null, error: null },
    ])

    const { linkSignupAttribution } = await import('@/lib/attribution/registration-link')
    const result = await linkSignupAttribution({
      cookieStore: createCookieStore('session-1'),
      userId: 'usr_1',
    })

    expect(result).toEqual({
      status: 'linked',
      linkedAttributionId: 'attr_latest',
      shouldClearCookie: true,
      errorForLog: null,
    })
    expect(
      supabaseMock.operations.map((operation) => `${operation.table}:${operation.type}`)
    ).toEqual([
      'attribution_user_links:select',
      'attribution_user_links:eq',
      'attribution_user_links:eq',
      'attribution_user_links:maybeSingle',
      'attributions:select',
      'attributions:eq',
      'attributions:eq',
      'attributions:order',
      'attributions:limit',
      'attributions:maybeSingle',
      'attribution_user_links:insert',
    ])
  })

  it('falls back to first_touch when latest_touch does not exist', async () => {
    supabaseMock.setQueryResults([
      { data: null, error: null },
      { data: null, error: null },
      { data: { id: 'attr_first' }, error: null },
      { data: null, error: null },
    ])

    const { linkSignupAttribution } = await import('@/lib/attribution/registration-link')
    const result = await linkSignupAttribution({
      cookieStore: createCookieStore('session-1'),
      userId: 'usr_1',
    })

    expect(result).toEqual({
      status: 'linked',
      linkedAttributionId: 'attr_first',
      shouldClearCookie: true,
      errorForLog: null,
    })
    expect(
      supabaseMock.operations
        .filter((operation) => operation.table === 'attributions' && operation.type === 'eq')
        .map((operation) => operation.args)
    ).toEqual([
      ['session_key', 'session-1'],
      ['touchpoint_type', 'latest_touch'],
      ['session_key', 'session-1'],
      ['touchpoint_type', 'first_touch'],
    ])
  })

  it('returns noop and requests cookie clearing when no attribution row matches the session key', async () => {
    supabaseMock.setQueryResults([
      { data: null, error: null },
      { data: null, error: null },
      { data: null, error: null },
    ])

    const { linkSignupAttribution } = await import('@/lib/attribution/registration-link')
    const result = await linkSignupAttribution({
      cookieStore: createCookieStore('session-1'),
      userId: 'usr_1',
    })

    expect(result).toEqual({
      status: 'noop',
      linkedAttributionId: null,
      shouldClearCookie: true,
      errorForLog: null,
    })
  })

  it('persists a cookie snapshot before linking when the session has not been saved yet', async () => {
    const { buildAttributionPayload, serializeAttributionCookie } = await import('@/lib/attribution')

    supabaseMock.setQueryResults([
      { data: null, error: null },
      { data: null, error: null },
      { data: null, error: null },
      { data: null, error: null },
      { data: null, error: null },
    ])

    const { linkSignupAttribution } = await import('@/lib/attribution/registration-link')
    const result = await linkSignupAttribution({
      cookieStore: createCookieStore(
        serializeAttributionCookie(
          buildAttributionPayload({
            sessionKey: 'session-1',
            currentUrl:
              'https://kensetsu-engine.jp/auth/register?utm_source=google&utm_medium=cpc',
            referrer: 'https://www.google.com/search?q=%E5%BB%BA%E8%A8%AD',
            userAgent:
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
            now: new Date('2026-03-28T00:00:00.000Z'),
          })
        )
      ),
      userId: 'usr_1',
    })

    expect(result).toEqual({
      status: 'linked',
      linkedAttributionId: expect.stringMatching(/^attr_[A-Za-z0-9]{22}$/),
      shouldClearCookie: true,
      errorForLog: null,
    })

    const attributionInsert = supabaseMock.operations.find(
      (operation) => operation.table === 'attributions' && operation.type === 'insert'
    )
    const signupInsert = supabaseMock.operations.find(
      (operation) => operation.table === 'attribution_user_links' && operation.type === 'insert'
    )

    expect(attributionInsert?.args[0]).toMatchObject({
      session_key: 'session-1',
      landing_page:
        'https://kensetsu-engine.jp/auth/register?utm_source=google&utm_medium=cpc',
      landing_path: '/auth/register',
      source_type: 'paid',
      touchpoint_type: 'first_touch',
      utm_source: 'google',
      utm_medium: 'cpc',
      search_keyword: '建設',
    })
    expect(signupInsert?.args[0]).toMatchObject({
      attribution_id: result.linkedAttributionId,
      user_id: 'usr_1',
      link_type: 'signup',
    })
  })

  it('treats a unique violation during insert as a successful noop', async () => {
    supabaseMock.setQueryResults([
      { data: null, error: null },
      { data: { id: 'attr_latest' }, error: null },
      { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } },
    ])

    const { linkSignupAttribution } = await import('@/lib/attribution/registration-link')
    const result = await linkSignupAttribution({
      cookieStore: createCookieStore('session-1'),
      userId: 'usr_1',
    })

    expect(result).toEqual({
      status: 'noop',
      linkedAttributionId: null,
      shouldClearCookie: true,
      errorForLog: null,
    })
  })

  it('returns error with the original DB error payload for unexpected failures', async () => {
    const dbError = { message: 'database unavailable' }
    supabaseMock.setQueryResults([{ data: null, error: dbError }])

    const { linkSignupAttribution } = await import('@/lib/attribution/registration-link')
    const result = await linkSignupAttribution({
      cookieStore: createCookieStore('session-1'),
      userId: 'usr_1',
    })

    expect(result).toEqual({
      status: 'error',
      linkedAttributionId: null,
      shouldClearCookie: false,
      errorForLog: dbError,
    })
  })
})
