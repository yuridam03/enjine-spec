/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock ---
function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown }[] = []
  let resultIndex = 0

  function nextResult() {
    const r = results[resultIndex] ?? { data: null, error: null }
    resultIndex++
    return r
  }

  const chainMethods = [
    'select', 'insert', 'update', 'delete', 'upsert',
    'eq', 'neq', 'is', 'gt', 'gte', 'lte', 'in',
    'limit', 'order',
  ] as const

  function buildChain(table: string): Record<string, unknown> {
    const chain: Record<string, unknown> = {}
    for (const m of chainMethods) {
      chain[m] = (...args: unknown[]) => {
        calls.push({ table, method: m, args })
        return chain
      }
    }
    chain.single = async () => nextResult()
    chain.maybeSingle = async () => nextResult()
    chain.then = (resolve: (v: unknown) => void) => resolve(nextResult())
    return chain
  }

  const from = vi.fn((table: string) => buildChain(table))

  return {
    from,
    calls,
    setResults(r: { data: unknown; error: unknown }[]) {
      results = r
      resultIndex = 0
    },
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      from.mockClear()
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000002'

const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U_test',
  role: 'member' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

// --- Helpers ---
function createGetRequest(params?: string) {
  const url = params
    ? `http://localhost:3000/api/users/me/availability?${params}`
    : 'http://localhost:3000/api/users/me/availability'
  return new NextRequest(url, { method: 'GET' })
}

function createPostRequest(body: object) {
  return new NextRequest(
    'http://localhost:3000/api/users/me/availability',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  )
}

function createDeleteRequest(body: object) {
  return new NextRequest(
    'http://localhost:3000/api/users/me/availability',
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  )
}

function createDeleteRequestInvalid() {
  return new NextRequest(
    'http://localhost:3000/api/users/me/availability',
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-json',
    }
  )
}

function createPostRequestInvalid() {
  return new NextRequest(
    'http://localhost:3000/api/users/me/availability',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-json',
    }
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  // 2026-03-13 12:00 JST (03:00 UTC)
  vi.setSystemTime(new Date('2026-03-13T03:00:00Z'))
  supabaseMock.reset()
  mockGetCurrentUser.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

// =====================
// GET
// =====================
describe('GET /api/users/me/availability', () => {
  it('returns dates (200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{
      data: [
        { available_date: '2026-03-15' },
        { available_date: '2026-03-20' },
      ],
      error: null,
    }])

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest())

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.dates).toEqual(['2026-03-15', '2026-03-20'])
  })

  it('returns empty array when no dates (200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: [], error: null }])

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest())

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.dates).toEqual([])
  })

  it('respects from/to filters', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{
      data: [{ available_date: '2026-04-10' }],
      error: null,
    }])

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest('from=2026-04-01&to=2026-04-30'))

    expect(res.status).toBe(200)
    // Verify gte/lte were called
    const gteCalls = supabaseMock.calls.filter(c => c.method === 'gte')
    const lteCalls = supabaseMock.calls.filter(c => c.method === 'lte')
    expect(gteCalls).toHaveLength(1)
    expect(gteCalls[0].args).toEqual(['available_date', '2026-04-01'])
    expect(lteCalls).toHaveLength(1)
    expect(lteCalls[0].args).toEqual(['available_date', '2026-04-30'])
  })

  it('rejects invalid from format (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest('from=invalid'))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toContain('Invalid date format')
  })

  it('rejects invalid to format (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest('from=2026-03-01&to=invalid'))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toContain('Invalid date format')
  })

  it('rejects from > to (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest('from=2026-04-01&to=2026-03-01'))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toBe('from must be <= to')
  })

  it('rejects range exceeding 365 days (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest('from=2026-01-01&to=2027-01-02'))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toBe('Date range must not exceed 365 days')
  })

  it('uses from only with default to (200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: [], error: null }])

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest('from=2026-04-01'))

    expect(res.status).toBe(200)
  })

  it('rejects unauthenticated (401)', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest())

    expect(res.status).toBe(401)
  })

  it('rejects SMS unverified (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest())

    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.error).toBe('Phone verification required')
  })

  it('rejects no company (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: null,
    })

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest())

    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.error).toBe('Company membership required')
  })

  it('returns 500 on DB error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: null, error: { message: 'DB error' } }])

    const { GET } = await import('@/app/api/users/me/availability/route')
    const res = await GET(createGetRequest())

    expect(res.status).toBe(500)
  })
})

// =====================
// POST
// =====================
describe('POST /api/users/me/availability', () => {
  it('adds dates (201)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{
      data: [{ id: 'id1' }, { id: 'id2' }],
      error: null,
    }])

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequest({ dates: ['2026-03-15', '2026-03-20'] }))

    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.added).toBe(2)
  })

  it('handles duplicate dates (idempotent, 201)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: [], error: null }])

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequest({ dates: ['2026-03-15'] }))

    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.added).toBe(0)
  })

  it('rejects past dates (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequest({ dates: ['2026-03-12'] }))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toContain('Past date not allowed')
  })

  it('rejects empty array (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequest({ dates: [] }))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toBe('dates must not be empty')
  })

  it('rejects >93 dates (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const dates = Array.from({ length: 94 }, (_, i) => {
      const d = new Date('2026-03-13')
      d.setDate(d.getDate() + i)
      return d.toISOString().slice(0, 10)
    })

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequest({ dates }))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toBe('dates must not exceed 93 items')
  })

  it('rejects invalid date format (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequest({ dates: ['2026/03/15'] }))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toContain('Invalid date format')
  })

  it('rejects invalid JSON (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequestInvalid())

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toBe('Invalid JSON body')
  })

  it('rejects unauthenticated (401)', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequest({ dates: ['2026-03-15'] }))

    expect(res.status).toBe(401)
  })

  it('rejects no company (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: null,
    })

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequest({ dates: ['2026-03-15'] }))

    expect(res.status).toBe(403)
  })

  it('returns 500 on DB error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: null, error: { message: 'DB error' } }])

    const { POST } = await import('@/app/api/users/me/availability/route')
    const res = await POST(createPostRequest({ dates: ['2026-03-15'] }))

    expect(res.status).toBe(500)
  })
})

// =====================
// DELETE
// =====================
describe('DELETE /api/users/me/availability', () => {
  it('deletes dates (200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{
      data: [{ id: 'id1' }],
      error: null,
    }])

    const { DELETE } = await import('@/app/api/users/me/availability/route')
    const res = await DELETE(createDeleteRequest({ dates: ['2026-03-15'] }))

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.deleted).toBe(1)
  })

  it('handles non-existent dates (idempotent, 200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: [], error: null }])

    const { DELETE } = await import('@/app/api/users/me/availability/route')
    const res = await DELETE(createDeleteRequest({ dates: ['2026-03-15'] }))

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.deleted).toBe(0)
  })

  it('allows past dates in delete (200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: [{ id: 'id1' }], error: null }])

    const { DELETE } = await import('@/app/api/users/me/availability/route')
    const res = await DELETE(createDeleteRequest({ dates: ['2026-03-01'] }))

    expect(res.status).toBe(200)
  })

  it('rejects empty array (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { DELETE } = await import('@/app/api/users/me/availability/route')
    const res = await DELETE(createDeleteRequest({ dates: [] }))

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toBe('dates must not be empty')
  })

  it('rejects invalid JSON (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { DELETE } = await import('@/app/api/users/me/availability/route')
    const res = await DELETE(createDeleteRequestInvalid())

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toBe('Invalid JSON body')
  })

  it('rejects unauthenticated (401)', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { DELETE } = await import('@/app/api/users/me/availability/route')
    const res = await DELETE(createDeleteRequest({ dates: ['2026-03-15'] }))

    expect(res.status).toBe(401)
  })

  it('rejects no company (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: null,
    })

    const { DELETE } = await import('@/app/api/users/me/availability/route')
    const res = await DELETE(createDeleteRequest({ dates: ['2026-03-15'] }))

    expect(res.status).toBe(403)
  })

  it('returns 500 on DB error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: null, error: { message: 'DB error' } }])

    const { DELETE } = await import('@/app/api/users/me/availability/route')
    const res = await DELETE(createDeleteRequest({ dates: ['2026-03-15'] }))

    expect(res.status).toBe(500)
  })
})

// =====================
// Composite: POST → GET → DELETE → GET
// =====================
describe('Composite: data consistency', () => {
  it('POST → GET → DELETE → GET flow', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    // POST
    supabaseMock.setResults([{ data: [{ id: 'id1' }, { id: 'id2' }], error: null }])
    const { POST } = await import('@/app/api/users/me/availability/route')
    const postRes = await POST(createPostRequest({ dates: ['2026-03-15', '2026-03-20'] }))
    expect(postRes.status).toBe(201)
    expect((await postRes.json()).added).toBe(2)

    // GET (shows added dates)
    supabaseMock.setResults([{
      data: [
        { available_date: '2026-03-15' },
        { available_date: '2026-03-20' },
      ],
      error: null,
    }])
    const { GET } = await import('@/app/api/users/me/availability/route')
    const getRes = await GET(createGetRequest('from=2026-03-01&to=2026-03-31'))
    expect(getRes.status).toBe(200)
    expect((await getRes.json()).dates).toEqual(['2026-03-15', '2026-03-20'])

    // DELETE one date
    supabaseMock.setResults([{ data: [{ id: 'id1' }], error: null }])
    const { DELETE } = await import('@/app/api/users/me/availability/route')
    const delRes = await DELETE(createDeleteRequest({ dates: ['2026-03-15'] }))
    expect(delRes.status).toBe(200)
    expect((await delRes.json()).deleted).toBe(1)

    // GET again (only one date left)
    supabaseMock.setResults([{
      data: [{ available_date: '2026-03-20' }],
      error: null,
    }])
    const getRes2 = await GET(createGetRequest('from=2026-03-01&to=2026-03-31'))
    expect(getRes2.status).toBe(200)
    expect((await getRes2.json()).dates).toEqual(['2026-03-20'])
  })
})
