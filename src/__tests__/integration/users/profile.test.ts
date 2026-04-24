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
    'select', 'insert', 'update', 'delete',
    'eq', 'neq', 'is', 'gt', 'limit', 'order',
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
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const OTHER_USER_ID = 'usr_SEED000000000000000002'

const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U1234567890',
  role: 'member',
  phone_verified: true,
  phone_verified_at: Date.now(),
  iat: Date.now(),
  exp: Date.now() + 3600,
}

const mockUserRow = {
  id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U1234567890',
  display_name: '山田 太郎',
  avatar_url: 'https://example.com/avatar.png',
  phone_number: '09012345678',
  phone_verified: true,
  role: 'member',
  job_category: '大工',
  qualifications: ['一級建築士'],
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

const otherUserRow = {
  ...mockUserRow,
  id: OTHER_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U0987654321',
  display_name: '佐藤 花子',
}

// --- Helpers ---
function createPatchRequest(body: object) {
  return new NextRequest('http://localhost:3000/api/users/me', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

// --- Import routes (after mocks) ---
let GET_ME: () => Promise<Response>
let PATCH_ME: (req: NextRequest) => Promise<Response>
let GET_BY_ID: (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => Promise<Response>

beforeEach(async () => {
  supabaseMock.reset()
  mockGetCurrentUser.mockReset()

  const meRoute = await import('@/app/api/users/me/route')
  GET_ME = meRoute.GET
  PATCH_ME = meRoute.PATCH

  const idRoute = await import('@/app/api/users/[id]/route')
  GET_BY_ID = idRoute.GET
})

// =====================
// GET /api/users/me
// =====================
describe('GET /api/users/me', () => {
  it('returns 200 with full user profile (phone masked)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: mockUserRow, error: null }])

    const res = await GET_ME()
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.user.id).toBe(TEST_USER_ID)
    expect(data.user.displayName).toBe('山田 太郎')
    expect(data.user.phoneNumber).toBe('090-****-5678')
    expect(data.user.companyId).toBe(TEST_COMPANY_ID)
    expect(data.user.qualifications).toEqual(['一級建築士'])
    expect(data.user.jobCategory).toBe('大工')
    // line_user_id must not appear
    expect('lineUserId' in data.user).toBe(false)
    expect('line_user_id' in data.user).toBe(false)
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const res = await GET_ME()
    expect(res.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...authenticatedUser, phone_verified: false })
    const res = await GET_ME()
    expect(res.status).toBe(403)
  })

  it('returns 500 on DB error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: null, error: { message: 'DB connection failed' } }])

    const res = await GET_ME()
    expect(res.status).toBe(500)
  })
})

// =====================
// PATCH /api/users/me
// =====================
describe('PATCH /api/users/me', () => {
  it('updates displayName successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const updatedRow = { ...mockUserRow, display_name: '田中 一郎' }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const res = await PATCH_ME(createPatchRequest({ displayName: '田中 一郎' }))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.user.displayName).toBe('田中 一郎')
  })

  it('updates jobCategory successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const updatedRow = { ...mockUserRow, job_category: '電気工事' }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const res = await PATCH_ME(createPatchRequest({ jobCategory: '電気工事' }))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.user.jobCategory).toBe('電気工事')
  })

  it('updates qualifications successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const updatedRow = { ...mockUserRow, qualifications: ['二級建築士', '宅建'] }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const res = await PATCH_ME(createPatchRequest({ qualifications: ['二級建築士', '宅建'] }))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.user.qualifications).toEqual(['二級建築士', '宅建'])
  })

  it('clears qualifications with empty array', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const updatedRow = { ...mockUserRow, qualifications: [] }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const res = await PATCH_ME(createPatchRequest({ qualifications: [] }))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.user.qualifications).toEqual([])
  })

  it('updates all fields at once', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const updatedRow = {
      ...mockUserRow,
      display_name: '鈴木 次郎',
      job_category: '配管工',
      qualifications: ['一級管工事施工管理技士'],
    }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const res = await PATCH_ME(
      createPatchRequest({
        displayName: '鈴木 次郎',
        jobCategory: '配管工',
        qualifications: ['一級管工事施工管理技士'],
      })
    )
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.user.displayName).toBe('鈴木 次郎')
    expect(data.user.jobCategory).toBe('配管工')
  })

  it('returns 400 for empty object', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const res = await PATCH_ME(createPatchRequest({}))
    expect(res.status).toBe(400)
  })

  it('returns 400 for validation error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const res = await PATCH_ME(createPatchRequest({ displayName: '' }))
    expect(res.status).toBe(400)
  })

  it('ignores disallowed fields (company_id, role)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const updatedRow = { ...mockUserRow, display_name: '山田 太郎' }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const res = await PATCH_ME(
      createPatchRequest({
        displayName: '山田 太郎',
        company_id: 'hacked',
        role: 'admin',
      })
    )
    expect(res.status).toBe(200)
    // Verify only allowed fields were passed to update
    const updateCall = supabaseMock.calls.find(c => c.method === 'update')
    expect(updateCall).toBeDefined()
    const updateArg = updateCall!.args[0] as Record<string, unknown>
    expect('company_id' in updateArg).toBe(false)
    expect('role' in updateArg).toBe(false)
  })

  it('returns 403 when company_id is null', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...authenticatedUser, company_id: null })
    const res = await PATCH_ME(createPatchRequest({ displayName: '山田 太郎' }))
    expect(res.status).toBe(403)
  })

  it('converts jobCategory empty string to null', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const updatedRow = { ...mockUserRow, job_category: null }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const res = await PATCH_ME(createPatchRequest({ jobCategory: '  ' }))
    expect(res.status).toBe(200)
    // Verify null was sent to DB
    const updateCall = supabaseMock.calls.find(c => c.method === 'update')
    const updateArg = updateCall!.args[0] as Record<string, unknown>
    expect(updateArg.job_category).toBeNull()
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const res = await PATCH_ME(createPatchRequest({ displayName: '山田' }))
    expect(res.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...authenticatedUser, phone_verified: false })
    const res = await PATCH_ME(createPatchRequest({ displayName: '山田' }))
    expect(res.status).toBe(403)
  })
})

// =====================
// GET /api/users/[id]
// =====================
describe('GET /api/users/[id]', () => {
  function createGetRequest(id: string) {
    return new NextRequest(`http://localhost:3000/api/users/${id}`, { method: 'GET' })
  }
  function createParams(id: string) {
    return { params: Promise.resolve({ id }) }
  }

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const res = await GET_BY_ID(createGetRequest(OTHER_USER_ID), createParams(OTHER_USER_ID))
    expect(res.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({ ...authenticatedUser, phone_verified: false })
    const res = await GET_BY_ID(createGetRequest(OTHER_USER_ID), createParams(OTHER_USER_ID))
    expect(res.status).toBe(403)
  })

  it('returns 400 for invalid UUID format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const res = await GET_BY_ID(createGetRequest('not-a-uuid'), createParams('not-a-uuid'))
    expect(res.status).toBe(400)
  })

  it('returns full profile when viewing self', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: mockUserRow, error: null }])

    const res = await GET_BY_ID(createGetRequest(TEST_USER_ID), createParams(TEST_USER_ID))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.user.id).toBe(TEST_USER_ID)
    expect(data.user.phoneNumber).toBe('090-****-5678')
    expect(data.user.role).toBe('member')
    expect(data.user.updatedAt).toBeDefined()
  })

  it('returns public profile for other user with active company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: otherUserRow, error: null },    // users query
      { data: { status: 'active' }, error: null },  // companies query
    ])

    const res = await GET_BY_ID(createGetRequest(OTHER_USER_ID), createParams(OTHER_USER_ID))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.user.id).toBe(OTHER_USER_ID)
    expect(data.user.displayName).toBe('佐藤 花子')
    // Public response should NOT contain private fields
    expect('phoneNumber' in data.user).toBe(false)
    expect('phoneVerified' in data.user).toBe(false)
    expect('role' in data.user).toBe(false)
    expect('updatedAt' in data.user).toBe(false)
  })

  it('returns 404 for other user with provisional company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: otherUserRow, error: null },
      { data: { status: 'provisional' }, error: null },
    ])

    const res = await GET_BY_ID(createGetRequest(OTHER_USER_ID), createParams(OTHER_USER_ID))
    expect(res.status).toBe(404)
  })

  it('returns 404 for user without company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const noCompanyUser = { ...otherUserRow, company_id: null }
    supabaseMock.setResults([{ data: noCompanyUser, error: null }])

    const res = await GET_BY_ID(createGetRequest(OTHER_USER_ID), createParams(OTHER_USER_ID))
    expect(res.status).toBe(404)
  })

  it('returns 404 for non-existent user', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const nonExistentId = 'usr_TEST000000000000000099'
    supabaseMock.setResults([{ data: null, error: null }])

    const res = await GET_BY_ID(createGetRequest(nonExistentId), createParams(nonExistentId))
    expect(res.status).toBe(404)
  })

  it('returns 500 on DB error when fetching user', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const targetId = 'usr_TEST000000000000000099'
    supabaseMock.setResults([{ data: null, error: { message: 'DB connection failed' } }])

    const res = await GET_BY_ID(createGetRequest(targetId), createParams(targetId))
    expect(res.status).toBe(500)
  })
})
