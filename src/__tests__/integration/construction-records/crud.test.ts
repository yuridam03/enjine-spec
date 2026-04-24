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
const OTHER_USER_ID = 'usr_SEED000000000000000003'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000002'
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000004'
const RECORD_ID = 'crec_SEED000000000000000001'

const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U_test',
  role: 'member' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const mockRecordRow = {
  id: RECORD_ID,
  user_id: TEST_USER_ID,
  content: '木造住宅新築',
  count: 10,
  years_of_experience: 5,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

const validCreateBody = {
  content: '木造住宅新築',
  count: 10,
  yearsOfExperience: 5,
}

// --- Helpers ---
function createPostRequest(userId: string, body: object) {
  return new NextRequest(
    `http://localhost:3000/api/users/${userId}/construction-records`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  )
}

function createGetRequest(userId: string) {
  return new NextRequest(
    `http://localhost:3000/api/users/${userId}/construction-records`,
    { method: 'GET' }
  )
}

function createPatchRequest(userId: string, recordId: string, body: object) {
  return new NextRequest(
    `http://localhost:3000/api/users/${userId}/construction-records/${recordId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  )
}

function createDeleteRequest(userId: string, recordId: string) {
  return new NextRequest(
    `http://localhost:3000/api/users/${userId}/construction-records/${recordId}`,
    { method: 'DELETE' }
  )
}

beforeEach(() => {
  supabaseMock.reset()
  mockGetCurrentUser.mockReset()
})

// =====================
// POST (Create)
// =====================
describe('POST /api/users/[id]/construction-records', () => {
  it('creates a construction record (201)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: mockRecordRow, error: null }])

    const { POST } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await POST(
      createPostRequest(TEST_USER_ID, validCreateBody),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.constructionRecord.id).toBe(RECORD_ID)
    expect(json.constructionRecord.content).toBe('木造住宅新築')
    expect(json.constructionRecord.count).toBe(10)
    expect(json.constructionRecord.yearsOfExperience).toBe(5)
  })

  it('rejects unauthenticated user (401)', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await POST(
      createPostRequest(TEST_USER_ID, validCreateBody),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(401)
  })

  it('rejects SMS unverified user (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { POST } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await POST(
      createPostRequest(TEST_USER_ID, validCreateBody),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.error).toBe('Phone verification required')
  })

  it('rejects user without company (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: null,
    })

    const { POST } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await POST(
      createPostRequest(TEST_USER_ID, validCreateBody),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.error).toBe('Company membership required')
  })

  it('rejects creating for other user (403)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await POST(
      createPostRequest(OTHER_USER_ID, validCreateBody),
      { params: Promise.resolve({ id: OTHER_USER_ID }) }
    )

    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.error).toBe('Forbidden')
  })

  it('rejects invalid input (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await POST(
      createPostRequest(TEST_USER_ID, { content: '', count: 0, yearsOfExperience: -1 }),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(400)
  })
})

// =====================
// GET (List)
// =====================
describe('GET /api/users/[id]/construction-records', () => {
  it('returns own records (200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: [mockRecordRow], error: null }])

    const { GET } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await GET(
      createGetRequest(TEST_USER_ID),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.constructionRecords).toHaveLength(1)
    expect(json.constructionRecords[0].userId).toBe(TEST_USER_ID)
  })

  it('returns other user records when target has active company (200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: OTHER_USER_ID, company_id: OTHER_COMPANY_ID }, error: null },
      { data: { status: 'active' }, error: null },
      { data: [{ ...mockRecordRow, user_id: OTHER_USER_ID }], error: null },
    ])

    const { GET } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await GET(
      createGetRequest(OTHER_USER_ID),
      { params: Promise.resolve({ id: OTHER_USER_ID }) }
    )

    expect(res.status).toBe(200)
  })

  it('returns 404 when target user does not exist', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { code: 'PGRST116', message: 'not found' } },
    ])

    const { GET } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await GET(
      createGetRequest(OTHER_USER_ID),
      { params: Promise.resolve({ id: OTHER_USER_ID }) }
    )

    expect(res.status).toBe(404)
  })

  it('returns 404 when target user has no company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: OTHER_USER_ID, company_id: null }, error: null },
    ])

    const { GET } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await GET(
      createGetRequest(OTHER_USER_ID),
      { params: Promise.resolve({ id: OTHER_USER_ID }) }
    )

    expect(res.status).toBe(404)
  })

  it('returns 404 when target user company is provisional', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: OTHER_USER_ID, company_id: OTHER_COMPANY_ID }, error: null },
      { data: { status: 'provisional' }, error: null },
    ])

    const { GET } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await GET(
      createGetRequest(OTHER_USER_ID),
      { params: Promise.resolve({ id: OTHER_USER_ID }) }
    )

    expect(res.status).toBe(404)
  })

  it('returns empty array when user exists but has no records (200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: [], error: null }])

    const { GET } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await GET(
      createGetRequest(TEST_USER_ID),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.constructionRecords).toEqual([])
  })

  it('rejects unauthenticated user (401)', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await GET(
      createGetRequest(TEST_USER_ID),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(401)
  })

  it('rejects SMS unverified user (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { GET } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await GET(
      createGetRequest(TEST_USER_ID),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(403)
  })

  it('rejects user without company (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: null,
    })

    const { GET } = await import('@/app/api/users/[id]/construction-records/route')
    const res = await GET(
      createGetRequest(TEST_USER_ID),
      { params: Promise.resolve({ id: TEST_USER_ID }) }
    )

    expect(res.status).toBe(403)
  })
})

// =====================
// PATCH (Update)
// =====================
describe('PATCH /api/users/[id]/construction-records/[id]', () => {
  it('updates a construction record (200)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const updatedRow = { ...mockRecordRow, content: 'マンション大規模修繕', count: 20 }
    supabaseMock.setResults([{ data: updatedRow, error: null }])

    const { PATCH } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await PATCH(
      createPatchRequest(TEST_USER_ID, RECORD_ID, { content: 'マンション大規模修繕', count: 20 }),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.constructionRecord.content).toBe('マンション大規模修繕')
    expect(json.constructionRecord.count).toBe(20)
  })

  it('returns 404 when record not found', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { code: 'PGRST116', message: 'no rows' } },
    ])

    const { PATCH } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await PATCH(
      createPatchRequest(TEST_USER_ID, RECORD_ID, { content: 'test' }),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(404)
  })

  it('rejects updating other user record (403)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { PATCH } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await PATCH(
      createPatchRequest(OTHER_USER_ID, RECORD_ID, { content: 'test' }),
      { params: Promise.resolve({ id: OTHER_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(403)
  })

  it('rejects unauthenticated user (401)', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { PATCH } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await PATCH(
      createPatchRequest(TEST_USER_ID, RECORD_ID, { content: 'test' }),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(401)
  })

  it('rejects empty update body (400)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { PATCH } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await PATCH(
      createPatchRequest(TEST_USER_ID, RECORD_ID, {}),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(400)
  })

  it('rejects SMS unverified user (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { PATCH } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await PATCH(
      createPatchRequest(TEST_USER_ID, RECORD_ID, { content: 'test' }),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(403)
  })

  it('rejects user without company (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: null,
    })

    const { PATCH } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await PATCH(
      createPatchRequest(TEST_USER_ID, RECORD_ID, { content: 'test' }),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(403)
  })
})

// =====================
// DELETE
// =====================
describe('DELETE /api/users/[id]/construction-records/[id]', () => {
  it('deletes a construction record (204)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([{ data: { id: RECORD_ID }, error: null }])

    const { DELETE } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await DELETE(
      createDeleteRequest(TEST_USER_ID, RECORD_ID),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(204)
  })

  it('returns 404 when record not found', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { code: 'PGRST116', message: 'no rows' } },
    ])

    const { DELETE } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await DELETE(
      createDeleteRequest(TEST_USER_ID, RECORD_ID),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(404)
  })

  it('rejects deleting other user record (403)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { DELETE } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await DELETE(
      createDeleteRequest(OTHER_USER_ID, RECORD_ID),
      { params: Promise.resolve({ id: OTHER_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(403)
  })

  it('rejects unauthenticated user (401)', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { DELETE } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await DELETE(
      createDeleteRequest(TEST_USER_ID, RECORD_ID),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(401)
  })

  it('rejects SMS unverified user (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { DELETE } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await DELETE(
      createDeleteRequest(TEST_USER_ID, RECORD_ID),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(403)
  })

  it('rejects user without company (403)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: null,
    })

    const { DELETE } = await import('@/app/api/users/[id]/construction-records/[recordId]/route')
    const res = await DELETE(
      createDeleteRequest(TEST_USER_ID, RECORD_ID),
      { params: Promise.resolve({ id: TEST_USER_ID, recordId: RECORD_ID }) }
    )

    expect(res.status).toBe(403)
  })
})
