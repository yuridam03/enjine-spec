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
    'in',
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

const mockCreateNotificationsForCompany = vi.fn().mockResolvedValue(undefined)
vi.mock('@/lib/notifications/service', () => ({
  createNotificationsForCompany: (...args: unknown[]) => mockCreateNotificationsForCompany(...args),
}))

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_USER_ID_2 = 'usr_SEED000000000000000002'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000002'
const TEST_PROJECT_ID = 'prj_TEST000000000000000001'
const TEST_APPLICATION_ID = 'apl_TEST000000000000000001'

const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  line_user_id: 'U_test',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const phoneUnverifiedUser = {
  ...authenticatedUser,
  phone_verified: false,
}

const noCompanyUser = {
  ...authenticatedUser,
  company_id: null as string | null,
}

const validApplyBody = {
  projectId: TEST_PROJECT_ID,
  assignedUserIds: [TEST_USER_ID, TEST_USER_ID_2],
}

const mockActiveCompany = { status: 'active' }
const mockProvisionalCompany = { status: 'provisional' }
const mockSuspendedCompany = { status: 'suspended' }

const mockPublishedProject = {
  id: TEST_PROJECT_ID,
  company_id: OTHER_COMPANY_ID,
  status: 'published',
}

const mockOwnProject = {
  id: TEST_PROJECT_ID,
  company_id: TEST_COMPANY_ID,
  status: 'published',
}

const mockDraftProject = {
  id: TEST_PROJECT_ID,
  company_id: OTHER_COMPANY_ID,
  status: 'draft',
}

const mockApplicationRow = {
  id: TEST_APPLICATION_ID,
  project_id: TEST_PROJECT_ID,
  applicant_company_id: TEST_COMPANY_ID,
  assigned_user_ids: [TEST_USER_ID, TEST_USER_ID_2],
  status: 'pending',
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

// --- Helpers ---
function createPostRequest(body: object) {
  return new NextRequest('http://localhost:3000/api/applications', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

// =====================
// POST /api/applications
// =====================
describe('POST /api/applications', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    mockCreateNotificationsForCompany.mockReset()
    mockCreateNotificationsForCompany.mockResolvedValue(undefined)
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns 400 for invalid JSON body', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const request = new NextRequest('http://localhost:3000/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not valid json{{{',
    })
    const response = await POST(request)
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Invalid JSON')
  })

  it('creates application successfully with status=pending', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },       // company status
      { data: mockPublishedProject, error: null },     // project fetch
      { data: [{ id: TEST_USER_ID }, { id: TEST_USER_ID_2 }], error: null }, // user check
      { data: null, error: null },                     // duplicate check (no existing)
      { data: mockApplicationRow, error: null },       // insert
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))

    expect(response.status).toBe(201)
    const data = await response.json()
    expect(data.application).toBeDefined()
    expect(data.application.projectId).toBe(TEST_PROJECT_ID)
    expect(data.application.applicantCompanyId).toBe(TEST_COMPANY_ID)
    expect(data.application.assignedUserIds).toEqual([TEST_USER_ID, TEST_USER_ID_2])
    expect(data.application.status).toBe('pending')
    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith({
      companyId: OTHER_COMPANY_ID,
      type: 'new_application',
      title: '新しいメッセージが届きました',
      body: '案件にメッセージが届きました。応募管理から内容を確認してください。',
      referenceId: TEST_PROJECT_ID,
    })
  })

  it('returns 201 even when notification delivery fails', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    mockCreateNotificationsForCompany.mockRejectedValueOnce(new Error('notification failed'))
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: mockPublishedProject, error: null },
      { data: [{ id: TEST_USER_ID }, { id: TEST_USER_ID_2 }], error: null },
      { data: null, error: null },
      { data: mockApplicationRow, error: null },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))

    expect(response.status).toBe(201)
    expect(mockCreateNotificationsForCompany).toHaveBeenCalledTimes(1)
    expect(consoleSpy).toHaveBeenCalledWith(
      'Application notification failed:',
      expect.any(Error)
    )
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue(phoneUnverifiedUser)

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Phone verification required')
  })

  it('returns 403 for user without company', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Company membership required')
  })

  it('returns 403 for provisional company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockProvisionalCompany, error: null },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Active company registration required')
  })

  it('returns 403 for suspended company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockSuspendedCompany, error: null },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Active company registration required')
  })

  it('returns 400 for validation error (empty assignedUserIds)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest({
      projectId: TEST_PROJECT_ID,
      assignedUserIds: [],
    }))
    expect(response.status).toBe(400)
  })

  it('returns 400 for invalid projectId format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest({
      projectId: 'invalid-id',
      assignedUserIds: [TEST_USER_ID],
    }))
    expect(response.status).toBe(400)
  })

  it('returns 404 for non-existent project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: null, error: { message: 'not found' } }, // project not found
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(404)
    const data = await response.json()
    expect(data.error).toContain('Project not found')
  })

  it('returns 400 for non-published project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: mockDraftProject, error: null },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('not published')
  })

  it('returns 400 for own project application', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: mockOwnProject, error: null },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('own project')
  })

  it('returns 400 when assigned users do not belong to company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: mockPublishedProject, error: null },
      { data: [{ id: TEST_USER_ID }], error: null }, // only 1 of 2 found
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('do not belong to your company')
  })

  it('returns 409 for duplicate application', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: mockPublishedProject, error: null },
      { data: [{ id: TEST_USER_ID }, { id: TEST_USER_ID_2 }], error: null },
      { data: { id: TEST_APPLICATION_ID }, error: null }, // existing application
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(409)
    const data = await response.json()
    expect(data.error).toContain('Already applied')
  })

  it('handles UNIQUE constraint violation (race condition)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: mockPublishedProject, error: null },
      { data: [{ id: TEST_USER_ID }, { id: TEST_USER_ID_2 }], error: null },
      { data: null, error: null }, // no existing (race condition)
      { data: null, error: { code: '23505', message: 'unique violation' } }, // insert fails
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest(validApplyBody))
    expect(response.status).toBe(409)
  })

  it('deduplicates assignedUserIds before saving', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: mockPublishedProject, error: null },
      { data: [{ id: TEST_USER_ID }], error: null },
      { data: null, error: null },
      { data: { ...mockApplicationRow, assigned_user_ids: [TEST_USER_ID] }, error: null },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest({
      projectId: TEST_PROJECT_ID,
      assignedUserIds: [TEST_USER_ID, TEST_USER_ID], // duplicate
    }))

    expect(response.status).toBe(201)
    const data = await response.json()
    expect(data.application.assignedUserIds).toEqual([TEST_USER_ID])
  })

  it('returns 500 when DB insert fails with non-unique error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockActiveCompany, error: null },
      { data: mockPublishedProject, error: null },
      { data: [{ id: TEST_USER_ID }], error: null },
      { data: null, error: null },
      { data: null, error: { code: 'XXXXX', message: 'unexpected error' } },
    ])

    const { POST } = await import('@/app/api/applications/route')
    const response = await POST(createPostRequest({
      projectId: TEST_PROJECT_ID,
      assignedUserIds: [TEST_USER_ID],
    }))
    expect(response.status).toBe(500)
  })
})

// =====================
// GET /api/projects/[id]/application
// =====================
function createGetRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

describe('GET /api/projects/[id]/application', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns application data when applied', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_PROJECT_ID }, error: null }, // project exists
      { data: mockApplicationRow, error: null },       // application found
    ])

    const { GET } = await import('@/app/api/projects/[id]/application/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/application`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.application).toBeDefined()
    expect(data.application.projectId).toBe(TEST_PROJECT_ID)
    expect(data.application.status).toBe('pending')
  })

  it('returns null when not applied', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_PROJECT_ID }, error: null },
      { data: null, error: null }, // no application
    ])

    const { GET } = await import('@/app/api/projects/[id]/application/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/application`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.application).toBeNull()
  })

  it('returns 404 for non-existent project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } },
    ])

    const nonExistentId = 'prj_TEST000000000000000099'
    const { GET } = await import('@/app/api/projects/[id]/application/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${nonExistentId}/application`),
      { params: Promise.resolve({ id: nonExistentId }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for invalid ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/projects/[id]/application/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/bad-id/application'),
      { params: Promise.resolve({ id: 'bad-id' }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/projects/[id]/application/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/application`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue(phoneUnverifiedUser)

    const { GET } = await import('@/app/api/projects/[id]/application/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/application`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 403 for user without company', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)

    const { GET } = await import('@/app/api/projects/[id]/application/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/application`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(403)
  })
})
