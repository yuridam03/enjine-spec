/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock with chain + RPC support ---
function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown }[] = []
  let resultIndex = 0
  let rpcResults: { data: unknown; error: unknown }[] = []
  let rpcIndex = 0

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
  const rpc = vi.fn(async () => {
    const r = rpcResults[rpcIndex] ?? { data: null, error: null }
    rpcIndex++
    return r
  })

  return {
    from,
    rpc,
    calls,
    setResults(r: { data: unknown; error: unknown }[]) {
      results = r
      resultIndex = 0
    },
    setRpcResults(r: { data: unknown; error: unknown }[]) {
      rpcResults = r
      rpcIndex = 0
    },
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      rpcResults = []
      rpcIndex = 0
      from.mockClear()
      rpc.mockClear()
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
    rpc: supabaseMock.rpc,
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
  JWT_COOKIE_NAME: 'enjine_session',
  cookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 604800,
  },
}))

vi.mock('@/lib/auth/jwt', () => ({
  signJWT: vi.fn().mockResolvedValue('mock-jwt-token'),
  JWT_COOKIE_NAME: 'enjine_session',
  cookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 604800,
  },
}))

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const OTHER_USER_ID = 'usr_SEED000000000000000002'
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000002'

const adminUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U_test',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const memberUser = {
  ...adminUser,
  role: 'member' as const,
}

const adminDbRow = {
  id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  role: 'admin',
}

const mockMemberRows = [
  {
    id: TEST_USER_ID,
    display_name: '田中太郎',
    avatar_url: null,
    role: 'admin',
    job_category: '大工',
    created_at: '2026-03-13T00:00:00Z',
  },
  {
    id: OTHER_USER_ID,
    display_name: '山田花子',
    avatar_url: 'https://example.com/avatar.png',
    role: 'member',
    job_category: null,
    created_at: '2026-03-13T01:00:00Z',
  },
]

// --- Helpers ---
function createGetRequest(url: string) {
  return new NextRequest(`http://localhost:3000${url}`, { method: 'GET' })
}

function createPostRequest(url: string, body?: object) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
}

function createPatchRequest(url: string, body: object) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function createDeleteRequest(url: string) {
  return new NextRequest(`http://localhost:3000${url}`, { method: 'DELETE' })
}

// --- Tests ---

describe('GET /api/companies/[id]/invite', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.com')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('returns invite code and URL for admin', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    // First call: requireCompanyAdminFromDb (users query)
    // Second call: companies query for referral_code
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
      { data: { referral_code: 'ABCD1234' }, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/invite/route')
    const response = await GET(
      createGetRequest(`/api/companies/${TEST_COMPANY_ID}/invite`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.inviteCode).toBe('ABCD1234')
    expect(data.inviteUrl).toBe('https://app.example.com/auth/register?invite=ABCD1234')
  })

  it('returns 403 for non-admin', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)
    supabaseMock.setResults([
      { data: { id: TEST_USER_ID, company_id: TEST_COMPANY_ID, role: 'member' }, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/invite/route')
    const response = await GET(
      createGetRequest(`/api/companies/${TEST_COMPANY_ID}/invite`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 400 for invalid UUID', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const { GET } = await import('@/app/api/companies/[id]/invite/route')
    const response = await GET(
      createGetRequest('/api/companies/not-a-uuid/invite'),
      { params: Promise.resolve({ id: 'not-a-uuid' }) }
    )

    expect(response.status).toBe(400)
  })

  it('returns 401 for unauthenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/companies/[id]/invite/route')
    const response = await GET(
      createGetRequest(`/api/companies/${TEST_COMPANY_ID}/invite`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(401)
  })
})

describe('POST /api/companies/[id]/invite/regenerate', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.com')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('regenerates invite code for admin', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    // requireCompanyAdminFromDb
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
      { data: null, error: null }, // update success
    ])

    const { POST } = await import('@/app/api/companies/[id]/invite/regenerate/route')
    const response = await POST(
      createPostRequest(`/api/companies/${TEST_COMPANY_ID}/invite/regenerate`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.inviteCode).toBeDefined()
    expect(data.inviteUrl).toContain('https://app.example.com/auth/register?invite=')
  })

  it('returns 403 for non-admin', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)
    supabaseMock.setResults([
      { data: { id: TEST_USER_ID, company_id: TEST_COMPANY_ID, role: 'member' }, error: null },
    ])

    const { POST } = await import('@/app/api/companies/[id]/invite/regenerate/route')
    const response = await POST(
      createPostRequest(`/api/companies/${TEST_COMPANY_ID}/invite/regenerate`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
  })
})

describe('GET /api/companies/[id]/members', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('returns member list for same company member', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)
    supabaseMock.setResults([
      // DB user lookup
      { data: { company_id: TEST_COMPANY_ID }, error: null },
      // Members query
      { data: mockMemberRows, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/members/route')
    const response = await GET(
      createGetRequest(`/api/companies/${TEST_COMPANY_ID}/members`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.members).toHaveLength(2)
    expect(data.members[0].displayName).toBe('田中太郎')
    expect(data.members[0].role).toBe('admin')
    expect(data.members[1].displayName).toBe('山田花子')
    expect(data.members[1].role).toBe('member')
  })

  it('returns 403 for member of different company', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...memberUser,
      company_id: OTHER_COMPANY_ID,
    })
    // DB says user belongs to OTHER_COMPANY_ID, not TEST_COMPANY_ID
    supabaseMock.setResults([
      { data: { company_id: OTHER_COMPANY_ID }, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/members/route')
    const response = await GET(
      createGetRequest(`/api/companies/${TEST_COMPANY_ID}/members`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 400 for invalid UUID', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const { GET } = await import('@/app/api/companies/[id]/members/route')
    const response = await GET(
      createGetRequest('/api/companies/not-uuid/members'),
      { params: Promise.resolve({ id: 'not-uuid' }) }
    )

    expect(response.status).toBe(400)
  })

  it('returns 401 for unauthenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/companies/[id]/members/route')
    const response = await GET(
      createGetRequest(`/api/companies/${TEST_COMPANY_ID}/members`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 for removed user with stale JWT', async () => {
    // JWT says user is in TEST_COMPANY_ID, but DB says company_id is null (removed)
    mockGetCurrentUser.mockResolvedValue(memberUser)
    supabaseMock.setResults([
      { data: { company_id: null }, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/members/route')
    const response = await GET(
      createGetRequest(`/api/companies/${TEST_COMPANY_ID}/members`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )

    expect(response.status).toBe(403)
  })
})

describe('PATCH /api/companies/[id]/members/[memberId]', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('changes member role to admin', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    // requireCompanyAdminFromDb
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
    ])
    supabaseMock.setRpcResults([
      { data: null, error: null },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await PATCH(
      createPatchRequest(
        `/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`,
        { role: 'admin' }
      ),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.userId).toBe(OTHER_USER_ID)
    expect(data.role).toBe('admin')
  })

  it('returns 400 when admin tries to change own role', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await PATCH(
      createPatchRequest(
        `/api/companies/${TEST_COMPANY_ID}/members/${TEST_USER_ID}`,
        { role: 'member' }
      ),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: TEST_USER_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toBe('Cannot change own role')
  })

  it('returns 400 when demoting last admin', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
    ])
    supabaseMock.setRpcResults([
      { data: null, error: { message: 'LAST_ADMIN_CANNOT_DEMOTE' } },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await PATCH(
      createPatchRequest(
        `/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`,
        { role: 'member' }
      ),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toBe('At least one admin required')
  })

  it('returns 404 when target is not in same company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
    ])
    supabaseMock.setRpcResults([
      { data: null, error: { message: 'MEMBER_NOT_FOUND' } },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await PATCH(
      createPatchRequest(
        `/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`,
        { role: 'admin' }
      ),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 403 when member tries to change roles', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)
    // DB says member, not admin
    supabaseMock.setResults([
      { data: { id: TEST_USER_ID, company_id: TEST_COMPANY_ID, role: 'member' }, error: null },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await PATCH(
      createPatchRequest(
        `/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`,
        { role: 'admin' }
      ),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 400 for invalid UUID', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)

    const { PATCH } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await PATCH(
      createPatchRequest(
        `/api/companies/${TEST_COMPANY_ID}/members/not-uuid`,
        { role: 'admin' }
      ),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: 'not-uuid' }) }
    )

    expect(response.status).toBe(400)
  })

  it('returns 400 for invalid role value', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await PATCH(
      createPatchRequest(
        `/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`,
        { role: 'superadmin' }
      ),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(400)
  })

  it('returns 403 when JWT=admin but DB=member (stale JWT)', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    // DB returns member role (demoted after JWT issued)
    supabaseMock.setResults([
      { data: { id: TEST_USER_ID, company_id: TEST_COMPANY_ID, role: 'member' }, error: null },
    ])

    const { PATCH } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await PATCH(
      createPatchRequest(
        `/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`,
        { role: 'admin' }
      ),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(403)
  })
})

describe('DELETE /api/companies/[id]/members/[memberId]', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('removes member successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
    ])
    supabaseMock.setRpcResults([
      { data: null, error: null },
    ])

    const { DELETE } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await DELETE(
      createDeleteRequest(`/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.success).toBe(true)
  })

  it('returns 400 when admin tries to remove self', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
    ])

    const { DELETE } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await DELETE(
      createDeleteRequest(`/api/companies/${TEST_COMPANY_ID}/members/${TEST_USER_ID}`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: TEST_USER_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toBe('Cannot remove yourself')
  })

  it('returns 400 when removing last admin', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
    ])
    supabaseMock.setRpcResults([
      { data: null, error: { message: 'LAST_ADMIN_CANNOT_REMOVE' } },
    ])

    const { DELETE } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await DELETE(
      createDeleteRequest(`/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toBe('At least one admin required')
  })

  it('returns 403 when member tries to remove', async () => {
    mockGetCurrentUser.mockResolvedValue(memberUser)
    supabaseMock.setResults([
      { data: { id: TEST_USER_ID, company_id: TEST_COMPANY_ID, role: 'member' }, error: null },
    ])

    const { DELETE } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await DELETE(
      createDeleteRequest(`/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 404 when target not in company', async () => {
    mockGetCurrentUser.mockResolvedValue(adminUser)
    supabaseMock.setResults([
      { data: adminDbRow, error: null },
    ])
    supabaseMock.setRpcResults([
      { data: null, error: { message: 'MEMBER_NOT_FOUND' } },
    ])

    const { DELETE } = await import('@/app/api/companies/[id]/members/[memberId]/route')
    const response = await DELETE(
      createDeleteRequest(`/api/companies/${TEST_COMPANY_ID}/members/${OTHER_USER_ID}`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID, memberId: OTHER_USER_ID }) }
    )

    expect(response.status).toBe(404)
  })
})
