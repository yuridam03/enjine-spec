/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock ---
function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown; count?: number }[] = []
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
    setResults(r: { data: unknown; error: unknown; count?: number }[]) {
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
const USER = {
  user_id: 'usr_SEED000000000000000001',
  company_id: 'cmp_SEED000000000000000001',
  phone_verified: true,
  role: 'admin',
}

const NOTIFICATION_ROW = {
  id: 'ntf_AAAAAAAAAAAAAAAAAAAAAA',
  user_id: 'usr_SEED000000000000000001',
  type: 'new_message',
  title: '新着メッセージ',
  body: 'テストメッセージ',
  reference_id: 'chrm_AAAAAAAAAAAAAAAAAAAAAA',
  is_read: false,
  created_at: '2026-03-13T10:00:00.000Z',
}

// --- GET /api/notifications ---
describe('GET /api/notifications', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 if not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { GET } = await import('@/app/api/notifications/route')
    const req = new NextRequest('http://localhost/api/notifications')
    const res = await GET(req)
    expect(res.status).toBe(401)
  })

  it('returns 403 if phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...USER, phone_verified: false })
    const { GET } = await import('@/app/api/notifications/route')
    const req = new NextRequest('http://localhost/api/notifications')
    const res = await GET(req)
    expect(res.status).toBe(403)
  })

  it('returns notifications list with nextCursor=null when no more', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: [NOTIFICATION_ROW], error: null },
    ])
    const { GET } = await import('@/app/api/notifications/route')
    const req = new NextRequest('http://localhost/api/notifications?limit=20')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.notifications).toHaveLength(1)
    expect(body.notifications[0].id).toBe('ntf_AAAAAAAAAAAAAAAAAAAAAA')
    expect(body.notifications[0].userId).toBe('usr_SEED000000000000000001')
    expect(body.nextCursor).toBeNull()
  })

  it('returns empty array when no notifications', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: [], error: null },
    ])
    const { GET } = await import('@/app/api/notifications/route')
    const req = new NextRequest('http://localhost/api/notifications')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.notifications).toHaveLength(0)
    expect(body.nextCursor).toBeNull()
  })

  it('applies unreadOnly filter', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: [NOTIFICATION_ROW], error: null },
    ])
    const { GET } = await import('@/app/api/notifications/route')
    const req = new NextRequest('http://localhost/api/notifications?unreadOnly=true')
    const res = await GET(req)
    expect(res.status).toBe(200)
    // Verify eq was called with is_read, false
    const isReadCall = supabaseMock.calls.find(
      c => c.method === 'eq' && c.args[0] === 'is_read' && c.args[1] === false
    )
    expect(isReadCall).toBeDefined()
  })

  it('returns nextCursor when there are more results', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    // 2 items when limit=1 → hasMore=true
    const row1 = { ...NOTIFICATION_ROW, id: 'ntf_AAAAAAAAAAAAAAAAAAAAAA', created_at: '2026-03-13T10:00:00.000Z' }
    const row2 = { ...NOTIFICATION_ROW, id: 'ntf_BBBBBBBBBBBBBBBBBBBBBB', created_at: '2026-03-13T09:00:00.000Z' }
    supabaseMock.setResults([
      { data: [row1, row2], error: null },
    ])
    const { GET } = await import('@/app/api/notifications/route')
    const req = new NextRequest('http://localhost/api/notifications?limit=1')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.notifications).toHaveLength(1)
    expect(body.nextCursor).toBe('2026-03-13T10:00:00.000Z|ntf_AAAAAAAAAAAAAAAAAAAAAA')
  })
})

// --- GET /api/notifications/unread-count ---
describe('GET /api/notifications/unread-count', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 if not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { GET } = await import('@/app/api/notifications/unread-count/route')
    const res = await GET()
    expect(res.status).toBe(401)
  })

  it('returns 403 if phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...USER, phone_verified: false })
    const { GET } = await import('@/app/api/notifications/unread-count/route')
    const res = await GET()
    expect(res.status).toBe(403)
  })

  it('returns unread count', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: null, error: null, count: 5 },
    ])
    const { GET } = await import('@/app/api/notifications/unread-count/route')
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.unreadCount).toBe(5)
  })

  it('returns 0 when all read', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: null, error: null, count: 0 },
    ])
    const { GET } = await import('@/app/api/notifications/unread-count/route')
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.unreadCount).toBe(0)
  })
})

// --- PATCH /api/notifications/[id] ---
describe('PATCH /api/notifications/[id]', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 if not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { PATCH } = await import('@/app/api/notifications/[id]/route')
    const req = new NextRequest('http://localhost/api/notifications/ntf_AAAAAAAAAAAAAAAAAAAAAA', { method: 'PATCH' })
    const res = await PATCH(req, { params: Promise.resolve({ id: 'ntf_AAAAAAAAAAAAAAAAAAAAAA' }) })
    expect(res.status).toBe(401)
  })

  it('returns 404 for invalid ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    const { PATCH } = await import('@/app/api/notifications/[id]/route')
    const req = new NextRequest('http://localhost/api/notifications/invalid-id', { method: 'PATCH' })
    const res = await PATCH(req, { params: Promise.resolve({ id: 'invalid-id' }) })
    expect(res.status).toBe(404)
  })

  it('marks notification as read', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: { ...NOTIFICATION_ROW, is_read: true }, error: null },
    ])
    const { PATCH } = await import('@/app/api/notifications/[id]/route')
    const req = new NextRequest('http://localhost/api/notifications/ntf_AAAAAAAAAAAAAAAAAAAAAA', { method: 'PATCH' })
    const res = await PATCH(req, { params: Promise.resolve({ id: 'ntf_AAAAAAAAAAAAAAAAAAAAAA' }) })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.notification.isRead).toBe(true)
  })

  it('returns 404 when notification not found or belongs to another user', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: null, error: { code: 'PGRST116', message: 'not found' } },
    ])
    const { PATCH } = await import('@/app/api/notifications/[id]/route')
    const req = new NextRequest('http://localhost/api/notifications/ntf_ZZZZZZZZZZZZZZZZZZZZZZ', { method: 'PATCH' })
    const res = await PATCH(req, { params: Promise.resolve({ id: 'ntf_ZZZZZZZZZZZZZZZZZZZZZZ' }) })
    expect(res.status).toBe(404)
  })
})

function makeReadAllRequest() {
  return new NextRequest('http://localhost/api/notifications/read-all', { method: 'PATCH' })
}

// --- PATCH /api/notifications/read-all ---
describe('PATCH /api/notifications/read-all', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('returns 401 if not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { PATCH } = await import('@/app/api/notifications/read-all/route')
    const res = await PATCH(makeReadAllRequest())
    expect(res.status).toBe(401)
  })

  it('returns 403 if phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...USER, phone_verified: false })
    const { PATCH } = await import('@/app/api/notifications/read-all/route')
    const res = await PATCH(makeReadAllRequest())
    expect(res.status).toBe(403)
  })

  it('marks all notifications as read and returns count', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: null, error: null, count: 3 }, // count query
      { data: null, error: null },             // update query
    ])
    const { PATCH } = await import('@/app/api/notifications/read-all/route')
    const res = await PATCH(makeReadAllRequest())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.updatedCount).toBe(3)
  })

  it('returns updatedCount=0 when no unread notifications', async () => {
    mockGetCurrentUser.mockResolvedValue(USER)
    supabaseMock.setResults([
      { data: null, error: null, count: 0 },
      { data: null, error: null },
    ])
    const { PATCH } = await import('@/app/api/notifications/read-all/route')
    const res = await PATCH(makeReadAllRequest())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.updatedCount).toBe(0)
  })
})
