/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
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
    'select', 'insert', 'update', 'delete', 'eq', 'neq', 'is', 'in',
    'gt', 'gte', 'lt', 'lte', 'limit', 'order', 'or', 'not', 'contains',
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
    from, calls,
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

const USER = {
  user_id: 'usr_SEED000000000000000001',
  company_id: 'cmp_SEED000000000000000001',
  phone_verified: true,
  role: 'admin',
}

describe('GET /api/notifications/settings', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 if not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { GET } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings')
    const res = await GET(req)
    expect(res.status).toBe(401)
  })

  it('returns current notification settings', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { line_notification_enabled: true }, error: null },
    ])
    const { GET } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.lineNotificationEnabled).toBe(true)
  })

  it('returns lineNotificationEnabled=false when disabled', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { line_notification_enabled: false }, error: null },
    ])
    const { GET } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.lineNotificationEnabled).toBe(false)
  })

  it('returns 500 on database error', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: null, error: { message: 'DB error' } },
    ])
    const { GET } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings')
    const res = await GET(req)
    expect(res.status).toBe(500)
  })
})

describe('PATCH /api/notifications/settings', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 if not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { PATCH } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings', {
      method: 'PATCH',
      body: JSON.stringify({ lineNotificationEnabled: false }),
    })
    const res = await PATCH(req)
    expect(res.status).toBe(401)
  })

  it('updates notification settings to false', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: null, error: null },
    ])
    const { PATCH } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings', {
      method: 'PATCH',
      body: JSON.stringify({ lineNotificationEnabled: false }),
    })
    const res = await PATCH(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.lineNotificationEnabled).toBe(false)
    // Verify update was called on users table
    const updateCall = supabaseMock.calls.find(c => c.method === 'update')
    expect(updateCall).toBeDefined()
    expect(updateCall!.args[0]).toEqual({ line_notification_enabled: false })
  })

  it('updates notification settings to true', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: null, error: null },
    ])
    const { PATCH } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings', {
      method: 'PATCH',
      body: JSON.stringify({ lineNotificationEnabled: true }),
    })
    const res = await PATCH(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.lineNotificationEnabled).toBe(true)
  })

  it('returns 400 when lineNotificationEnabled is not a boolean', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    const { PATCH } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings', {
      method: 'PATCH',
      body: JSON.stringify({ lineNotificationEnabled: 'yes' }),
    })
    const res = await PATCH(req)
    expect(res.status).toBe(400)
  })

  it('returns 400 when body is missing lineNotificationEnabled', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    const { PATCH } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings', {
      method: 'PATCH',
      body: JSON.stringify({}),
    })
    const res = await PATCH(req)
    expect(res.status).toBe(400)
  })

  it('returns 500 on database error', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: null, error: { message: 'DB error' } },
    ])
    const { PATCH } = await import('@/app/api/notifications/settings/route')
    const req = new NextRequest('http://localhost/api/notifications/settings', {
      method: 'PATCH',
      body: JSON.stringify({ lineNotificationEnabled: true }),
    })
    const res = await PATCH(req)
    expect(res.status).toBe(500)
  })
})
