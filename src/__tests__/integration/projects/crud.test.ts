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
    'select',
    'insert',
    'update',
    'delete',
    'eq',
    'neq',
    'is',
    'gt',
    'limit',
    'order',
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
const TEST_PROJECT_ID = 'prj_TEST000000000000000001'
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000002'

const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U_test',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const noCompanyUser = {
  ...authenticatedUser,
  company_id: null as string | null,
}

const validCreateBody = {
  title: '外壁塗装工事',
  description: '3階建てビルの外壁塗装作業。',
  requiredJobCategories: ['塗装工'],
  requiredHeadcount: 5,
  location: '東京都新宿区',
  startDate: '2026-04-01',
  endDate: '2026-04-30',
  compensation: '日給18,000円',
  requiredQualifications: ['足場の組立て等作業主任者'],
  requiredExperienceYears: 3,
}

const mockProjectRow = {
  id: TEST_PROJECT_ID,
  company_id: TEST_COMPANY_ID,
  created_by_user_id: TEST_USER_ID,
  title: '外壁塗装工事',
  description: '3階建てビルの外壁塗装作業。',
  required_job_categories: ['塗装工'],
  required_headcount: 5,
  location: '東京都新宿区',
  start_date: '2026-04-01',
  end_date: '2026-04-30',
  compensation: '日給18,000円',
  required_qualifications: ['足場の組立て等作業主任者'],
  required_experience_years: 3,
  status: 'under_review',
  rejection_reason: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

const mockActiveCompany = { status: 'active' }
const mockProvisionalCompany = { status: 'provisional' }
const mockSuspendedCompany = { status: 'suspended' }

// --- Helpers ---
function createPostRequest(body: object) {
  return new NextRequest('http://localhost:3000/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function createGetRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

function createPatchRequest(id: string, body: object) {
  return new NextRequest(`http://localhost:3000/api/projects/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function createDeleteRequest(id: string) {
  return new NextRequest(`http://localhost:3000/api/projects/${id}`, {
    method: 'DELETE',
  })
}

// =====================
// POST /api/projects
// =====================
describe('POST /api/projects', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('creates project successfully with status under_review', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    // 1st query: company status check, 2nd query: insert result
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: mockProjectRow, error: null },
    ])

    const { POST } = await import('@/app/api/projects/route')
    const response = await POST(createPostRequest(validCreateBody))

    expect(response.status).toBe(201)
    const data = await response.json()
    expect(data.project).toBeDefined()
    expect(data.project.title).toBe('外壁塗装工事')
    expect(data.project.status).toBe('under_review')
    expect(data.project.companyId).toBe(TEST_COMPANY_ID)
    expect(data.project.createdByUserId).toBe(TEST_USER_ID)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/projects/route')
    const response = await POST(createPostRequest(validCreateBody))
    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { POST } = await import('@/app/api/projects/route')
    const response = await POST(createPostRequest(validCreateBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Phone verification required')
  })

  it('returns 403 for user without company', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)

    const { POST } = await import('@/app/api/projects/route')
    const response = await POST(createPostRequest(validCreateBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Company membership required')
  })

  it('returns 403 for provisional company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockProvisionalCompany, error: null },
    ])

    const { POST } = await import('@/app/api/projects/route')
    const response = await POST(createPostRequest(validCreateBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('本登録企業のみ案件を投稿できます')
  })

  it('returns 403 for suspended company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockSuspendedCompany, error: null },
    ])

    const { POST } = await import('@/app/api/projects/route')
    const response = await POST(createPostRequest(validCreateBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('本登録企業のみ案件を投稿できます')
  })

  it('returns 400 for validation error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
    ])

    const { POST } = await import('@/app/api/projects/route')
    const response = await POST(
      createPostRequest({ title: '工事' }) // missing required fields
    )
    expect(response.status).toBe(400)
  })

  it('returns 500 when DB insert fails', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: null, error: { message: 'DB error' } },
    ])

    const { POST } = await import('@/app/api/projects/route')
    const response = await POST(createPostRequest(validCreateBody))
    expect(response.status).toBe(500)
  })
})

// =====================
// GET /api/projects
// =====================
describe('GET /api/projects', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns own company projects sorted by created_at DESC', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockProjectRow], error: null },
    ])

    const { GET } = await import('@/app/api/projects/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects')
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.projects).toHaveLength(1)
    expect(data.projects[0].title).toBe('外壁塗装工事')
  })

  it('filters by status query param', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockProjectRow], error: null },
    ])

    const { GET } = await import('@/app/api/projects/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects?status=under_review')
    )

    expect(response.status).toBe(200)
    // Verify eq was called with status filter
    const statusEq = supabaseMock.calls.find(
      c => c.method === 'eq' && c.args[0] === 'status'
    )
    expect(statusEq).toBeDefined()
    expect(statusEq!.args[1]).toBe('under_review')
  })

  it('ignores invalid status query param', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [], error: null },
    ])

    const { GET } = await import('@/app/api/projects/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects?status=invalid_status')
    )

    expect(response.status).toBe(200)
    // Verify no status eq was called
    const statusEq = supabaseMock.calls.find(
      c => c.method === 'eq' && c.args[0] === 'status'
    )
    expect(statusEq).toBeUndefined()
  })

  it('returns 403 for user without company', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)

    const { GET } = await import('@/app/api/projects/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects')
    )
    expect(response.status).toBe(403)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/projects/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects')
    )
    expect(response.status).toBe(401)
  })
})

// =====================
// GET /api/projects/[id]
// =====================
describe('GET /api/projects/[id]', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns own project (any status)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockProjectRow, error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.title).toBe('外壁塗装工事')
    expect(data.project.id).toBe(TEST_PROJECT_ID)
  })

  it('returns 200 for other company published project (Task 17: public view)', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: OTHER_COMPANY_ID,
    })
    const publishedProject = { ...mockProjectRow, status: 'published' }
    supabaseMock.setResults([
      { data: publishedProject, error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.title).toBe('外壁塗装工事')
  })

  it('returns 200 for published project when user has no company (Task 17: public view)', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)
    const publishedProject = { ...mockProjectRow, status: 'published' }
    supabaseMock.setResults([
      { data: publishedProject, error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.title).toBe('外壁塗装工事')
  })

  it('returns 404 for other company non-published project', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: OTHER_COMPANY_ID,
    })
    supabaseMock.setResults([
      { data: mockProjectRow, error: null }, // status=under_review
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for non-existent project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const nonExistentId = 'prj_TEST000000000000000099'
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${nonExistentId}`),
      { params: Promise.resolve({ id: nonExistentId }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for invalid ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/invalid-id'),
      { params: Promise.resolve({ id: 'invalid-id' }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(403)
  })
})

// =====================
// PATCH /api/projects/[id]
// =====================
describe('PATCH /api/projects/[id]', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('blocks editing under_review project content', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockProjectRow, error: null },           // fetch project (under_review)
      { data: mockActiveCompany, error: null },         // company status
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { title: '新しいタイトル' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('編集できません')
  })

  it('resets rejected project to draft on edit', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const rejectedProject = {
      ...mockProjectRow,
      status: 'rejected',
      rejection_reason: '内容不備',
    }
    const resetProject = {
      ...rejectedProject,
      title: '修正済みタイトル',
      status: 'draft',
      rejection_reason: null,
    }
    supabaseMock.setResults([
      { data: rejectedProject, error: null },           // fetch
      { data: mockActiveCompany, error: null },         // company
      { data: resetProject, error: null },              // update
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { title: '修正済みタイトル' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.status).toBe('draft')
    expect(data.project.rejectionReason).toBeNull()
  })

  it('closes published project (status → closed)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const publishedProject = { ...mockProjectRow, status: 'published' }
    const closedProject = { ...publishedProject, status: 'closed' }
    supabaseMock.setResults([
      { data: publishedProject, error: null },          // fetch
      { data: mockActiveCompany, error: null },         // company
      { data: closedProject, error: null },             // update
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { status: 'closed' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.status).toBe('closed')
  })

  it('rejects close + content update at same time', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const publishedProject = { ...mockProjectRow, status: 'published' }
    supabaseMock.setResults([
      { data: publishedProject, error: null },          // fetch
      { data: mockActiveCompany, error: null },         // company
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, {
        status: 'closed',
        title: '新しいタイトル',
      }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Cannot update content and close at the same time')
  })

  it('resubmits published project when user-visible content changes', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const publishedProject = { ...mockProjectRow, status: 'published' }
    const resubmittedProject = {
      ...publishedProject,
      title: '新しいタイトル',
      status: 'under_review',
    }
    supabaseMock.setResults([
      { data: publishedProject, error: null },          // fetch
      { data: mockActiveCompany, error: null },         // company
      { data: resubmittedProject, error: null },        // update
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { title: '新しいタイトル' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.status).toBe('under_review')
    expect(data.editResult).toBe('resubmitted')
  })

  it('keeps published project as-is on noop save', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const publishedProject = { ...mockProjectRow, status: 'published' }
    supabaseMock.setResults([
      { data: publishedProject, error: null },
      { data: mockActiveCompany, error: null },
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { title: publishedProject.title }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.status).toBe('published')
    expect(data.editResult).toBe('noop')
    expect(
      supabaseMock.calls.some((call) => call.table === 'projects' && call.method === 'update')
    ).toBe(false)
  })

  it('rejects published project resubmission when merged record fails review validation', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const publishedProject = { ...mockProjectRow, status: 'published' }
    supabaseMock.setResults([
      { data: publishedProject, error: null },
      { data: mockActiveCompany, error: null },
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { requiredJobCategories: [] }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.errorCode).toBe('VALIDATION_FAILED')
  })

  it('returns 409 when published project status changed before update', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const publishedProject = { ...mockProjectRow, status: 'published' }
    supabaseMock.setResults([
      { data: publishedProject, error: null },
      { data: mockActiveCompany, error: null },
      { data: null, error: null },
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { title: '新しいタイトル' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(409)
    const data = await response.json()
    expect(data.errorCode).toBe('STATUS_CHANGED')
  })

  it('rejects update of closed project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const closedProject = { ...mockProjectRow, status: 'closed' }
    supabaseMock.setResults([
      { data: closedProject, error: null },             // fetch
      { data: mockActiveCompany, error: null },         // company
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { title: '新しいタイトル' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('編集できません')
  })

  it('rejects close of non-published project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockProjectRow, error: null },            // under_review
      { data: mockActiveCompany, error: null },         // company
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { status: 'closed' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Only published projects can be closed')
  })

  it('returns 403 for other company project', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: OTHER_COMPANY_ID,
    })
    supabaseMock.setResults([
      { data: mockProjectRow, error: null },
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { title: '新タイトル' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 403 for suspended company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockProjectRow, error: null },
      { data: mockSuspendedCompany, error: null },
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { title: '新タイトル' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Company is suspended')
  })

  it('returns 400 for validation error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockProjectRow, error: null },
      { data: mockActiveCompany, error: null },
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, {}),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(400)
  })

  it('returns 404 for invalid ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest('bad-id', { title: 'test' }),
      { params: Promise.resolve({ id: 'bad-id' }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for non-existent project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } },
    ])

    const id = 'prj_TEST000000000000000099'
    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(id, { title: 'test' }),
      { params: Promise.resolve({ id }) }
    )

    expect(response.status).toBe(404)
  })

  it('silently ignores disallowed fields', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const draftProject = { ...mockProjectRow, status: 'draft' }
    const updatedRow = { ...draftProject, title: '新タイトル' }
    supabaseMock.setResults([
      { data: draftProject, error: null },
      { data: mockActiveCompany, error: null },
      { data: updatedRow, error: null },
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, {
        title: '新タイトル',
        companyId: 'cmp_HACK000000000000000001',
        createdByUserId: 'usr_HACK000000000000000001',
      }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.companyId).toBe(TEST_COMPANY_ID) // unchanged
  })

  it('validates date consistency on partial update', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const draftProject = { ...mockProjectRow, status: 'draft' }
    supabaseMock.setResults([
      { data: draftProject, error: null },
      { data: mockActiveCompany, error: null },
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    // only updating endDate to before existing startDate
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { endDate: '2026-03-15' }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('endDate must be on or after startDate')
  })

  it('accepts empty array update for requiredJobCategories', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const draftProject = { ...mockProjectRow, status: 'draft' }
    const updatedRow = { ...draftProject, required_job_categories: [] }
    supabaseMock.setResults([
      { data: draftProject, error: null },
      { data: mockActiveCompany, error: null },
      { data: updatedRow, error: null },
    ])

    const { PATCH } = await import('@/app/api/projects/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_PROJECT_ID, { requiredJobCategories: [] }),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.requiredJobCategories).toEqual([])
  })
})

// =====================
// DELETE /api/projects/[id]
// =====================
describe('DELETE /api/projects/[id]', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('deletes under_review project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_PROJECT_ID, company_id: TEST_COMPANY_ID, status: 'under_review' }, error: null },
      { data: mockActiveCompany, error: null },
      { data: null, error: null }, // delete success
    ])

    const { DELETE } = await import('@/app/api/projects/[id]/route')
    const response = await DELETE(
      createDeleteRequest(TEST_PROJECT_ID),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(204)
  })

  it('deletes rejected project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_PROJECT_ID, company_id: TEST_COMPANY_ID, status: 'rejected' }, error: null },
      { data: mockActiveCompany, error: null },
      { data: null, error: null },
    ])

    const { DELETE } = await import('@/app/api/projects/[id]/route')
    const response = await DELETE(
      createDeleteRequest(TEST_PROJECT_ID),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(204)
  })

  it('rejects deletion of published project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_PROJECT_ID, company_id: TEST_COMPANY_ID, status: 'published' }, error: null },
      { data: mockActiveCompany, error: null },
    ])

    const { DELETE } = await import('@/app/api/projects/[id]/route')
    const response = await DELETE(
      createDeleteRequest(TEST_PROJECT_ID),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(400)
  })

  it('rejects deletion of closed project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_PROJECT_ID, company_id: TEST_COMPANY_ID, status: 'closed' }, error: null },
      { data: mockActiveCompany, error: null },
    ])

    const { DELETE } = await import('@/app/api/projects/[id]/route')
    const response = await DELETE(
      createDeleteRequest(TEST_PROJECT_ID),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(400)
  })

  it('returns 403 for other company project', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      company_id: OTHER_COMPANY_ID,
    })
    supabaseMock.setResults([
      { data: { id: TEST_PROJECT_ID, company_id: TEST_COMPANY_ID, status: 'under_review' }, error: null },
    ])

    const { DELETE } = await import('@/app/api/projects/[id]/route')
    const response = await DELETE(
      createDeleteRequest(TEST_PROJECT_ID),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 403 for suspended company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_PROJECT_ID, company_id: TEST_COMPANY_ID, status: 'under_review' }, error: null },
      { data: mockSuspendedCompany, error: null },
    ])

    const { DELETE } = await import('@/app/api/projects/[id]/route')
    const response = await DELETE(
      createDeleteRequest(TEST_PROJECT_ID),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 404 for invalid ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { DELETE } = await import('@/app/api/projects/[id]/route')
    const response = await DELETE(
      createDeleteRequest('bad-id'),
      { params: Promise.resolve({ id: 'bad-id' }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for non-existent project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } },
    ])

    const id = 'prj_TEST000000000000000099'
    const { DELETE } = await import('@/app/api/projects/[id]/route')
    const response = await DELETE(
      createDeleteRequest(id),
      { params: Promise.resolve({ id }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { DELETE } = await import('@/app/api/projects/[id]/route')
    const response = await DELETE(
      createDeleteRequest(TEST_PROJECT_ID),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(401)
  })
})
