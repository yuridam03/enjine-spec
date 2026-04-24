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
    'contains',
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
  const rpc = vi.fn()

  return {
    from,
    rpc,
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
}))

// --- Test data ---
const POSTING_USER_ID = 'usr_SEED000000000000000001'
const APPLICANT_USER_ID = 'usr_SEED000000000000000002'
const POSTING_COMPANY_ID = 'cmp_SEED000000000000000001'
const APPLICANT_COMPANY_ID = 'cmp_SEED000000000000000002'
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000003'
const TEST_PROJECT_ID = 'prj_TEST000000000000000001'
const TEST_APPLICATION_ID = 'apl_TEST000000000000000001'
const TEST_CHAT_ROOM_ID = 'chrm_TEST00000000000000001'

const postingUser = {
  user_id: POSTING_USER_ID,
  company_id: POSTING_COMPANY_ID,
  line_user_id: 'U_posting',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const applicantUser = {
  user_id: APPLICANT_USER_ID,
  company_id: APPLICANT_COMPANY_ID,
  line_user_id: 'U_applicant',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const thirdPartyUser = {
  user_id: 'usr_SEED000000000000000099',
  company_id: OTHER_COMPANY_ID,
  line_user_id: 'U_third',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
}

const phoneUnverifiedUser = {
  ...postingUser,
  phone_verified: false,
}

const mockProject = {
  id: TEST_PROJECT_ID,
  company_id: POSTING_COMPANY_ID,
}

const mockProjectFull = {
  ...mockProject,
  title: 'テスト案件',
  description: '作業内容',
  location: '東京都',
  start_date: '2026-04-01',
  end_date: '2026-06-30',
  compensation: '日当25000円',
  status: 'published',
}

const mockPendingApplication = {
  id: TEST_APPLICATION_ID,
  project_id: TEST_PROJECT_ID,
  applicant_company_id: APPLICANT_COMPANY_ID,
  assigned_user_ids: [APPLICANT_USER_ID],
  status: 'pending',
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

const mockApprovedApplication = {
  ...mockPendingApplication,
  status: 'approved',
}

const mockApplicantCompanyFull = {
  id: APPLICANT_COMPANY_ID,
  name: '応募建設',
  address: '大阪府',
  contact_info: '06-1234-5678',
  specialties: '内装',
  strengths: '丁寧',
  receiving_interest: 'actively_looking',
  logo_url: null,
  photo_urls: [],
  average_rating: 4.0,
  identity_verification_status: 'verified',
  anti_social_check_status: 'verified',
  referral_badge: null,
}

const mockApplicantCompanyList = {
  id: APPLICANT_COMPANY_ID,
  name: '応募建設',
  address: '大阪府',
  specialties: '内装',
  strengths: '丁寧',
  receiving_interest: 'actively_looking',
  logo_url: null,
  average_rating: 4.0,
  identity_verification_status: 'verified',
  anti_social_check_status: 'verified',
  referral_badge: null,
}

const mockPostingCompany = {
  id: POSTING_COMPANY_ID,
  name: '投稿建設',
  contact_info: '03-9876-5432',
}

const mockUserRow = {
  id: APPLICANT_USER_ID,
  display_name: '田中太郎',
  job_category: '大工',
  qualifications: ['1級建築士'],
  avatar_url: null,
  company_id: APPLICANT_COMPANY_ID,
}

const mockUserRowFull = {
  ...mockUserRow,
  company_id: APPLICANT_COMPANY_ID,
}

// --- Helpers ---
function createGetRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

function createPostRequest(url: string) {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  })
}

// =====================
// GET /api/projects/[id]/applications
// =====================
describe('GET /api/projects/[id]/applications', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns application list for project owner', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.setResults([
      { data: mockProject, error: null },
      { data: [mockPendingApplication], error: null },
      { data: [mockApplicantCompanyList], error: null },
      { data: [mockUserRow], error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/applications/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/applications`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.applications).toHaveLength(1)
    expect(data.applications[0].applicantCompany.name).toBe('応募建設')
    expect(data.applications[0].assignedUsers).toHaveLength(1)
  })

  it('returns empty array when no applications', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.setResults([
      { data: mockProject, error: null },
      { data: [], error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/applications/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/applications`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.applications).toEqual([])
  })

  it('returns 403 for non-owner company', async () => {
    mockGetCurrentUser.mockResolvedValue(applicantUser)
    supabaseMock.setResults([
      { data: mockProject, error: null }, // project owned by POSTING_COMPANY_ID
    ])

    const { GET } = await import('@/app/api/projects/[id]/applications/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/applications`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 401 for unauthenticated user', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/projects/[id]/applications/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/applications`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 for phone unverified user', async () => {
    mockGetCurrentUser.mockResolvedValue(phoneUnverifiedUser)

    const { GET } = await import('@/app/api/projects/[id]/applications/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/applications`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 404 for invalid project ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)

    const { GET } = await import('@/app/api/projects/[id]/applications/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/bad-id/applications'),
      { params: Promise.resolve({ id: 'bad-id' }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for non-existent project', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.setResults([
      { data: null, error: null },
    ])

    const nonExistentId = 'prj_TEST000000000000000099'
    const { GET } = await import('@/app/api/projects/[id]/applications/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${nonExistentId}/applications`),
      { params: Promise.resolve({ id: nonExistentId }) }
    )

    expect(response.status).toBe(404)
  })
})

// =====================
// GET /api/applications/[id]
// =====================
describe('GET /api/applications/[id]', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns detail for posting company', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.setResults([
      { data: mockPendingApplication, error: null },
      { data: mockProjectFull, error: null },
      { data: mockApplicantCompanyFull, error: null },
      { data: mockPostingCompany, error: null },
      { data: [mockUserRowFull], error: null },
      { data: [], error: null }, // construction records
    ])

    const { GET } = await import('@/app/api/applications/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.application.project.title).toBe('テスト案件')
    expect(data.application.applicantCompany.name).toBe('応募建設')
    expect(data.application.assignedUsers).toHaveLength(1)
  })

  it('returns detail for applicant company', async () => {
    mockGetCurrentUser.mockResolvedValue(applicantUser)
    supabaseMock.setResults([
      { data: mockPendingApplication, error: null },
      { data: mockProjectFull, error: null },
      { data: mockApplicantCompanyFull, error: null },
      { data: mockPostingCompany, error: null },
      { data: [mockUserRowFull], error: null },
      { data: [], error: null },
    ])

    const { GET } = await import('@/app/api/applications/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(200)
  })

  it('returns 404 for third party company', async () => {
    mockGetCurrentUser.mockResolvedValue(thirdPartyUser)
    supabaseMock.setResults([
      { data: mockPendingApplication, error: null },
      { data: mockProjectFull, error: null },
    ])

    const { GET } = await import('@/app/api/applications/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('includes contact info when approved', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.setResults([
      { data: mockApprovedApplication, error: null },
      { data: mockProjectFull, error: null },
      { data: mockApplicantCompanyFull, error: null },
      { data: mockPostingCompany, error: null },
      { data: [mockUserRowFull], error: null },
      { data: [], error: null },
      { data: { id: TEST_CHAT_ROOM_ID }, error: null }, // chat room
    ])

    const { GET } = await import('@/app/api/applications/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.application.applicantCompany.contactInfo).toBe('06-1234-5678')
    expect(data.application.postingCompany.contactInfo).toBe('03-9876-5432')
    expect(data.application.applicantCompany.contactPhone).toBe('06-1234-5678')
    expect(data.application.postingCompany.contactPhone).toBe('03-9876-5432')
    expect(data.application.chatRoomId).toBe(TEST_CHAT_ROOM_ID)
  })

  it('hides contact info when pending', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.setResults([
      { data: mockPendingApplication, error: null },
      { data: mockProjectFull, error: null },
      { data: mockApplicantCompanyFull, error: null },
      { data: mockPostingCompany, error: null },
      { data: [mockUserRowFull], error: null },
      { data: [], error: null },
    ])

    const { GET } = await import('@/app/api/applications/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.application.applicantCompany.contactInfo).toBeNull()
    expect(data.application.postingCompany.contactInfo).toBeNull()
    expect(data.application.chatRoomId).toBeNull()
  })

  it('returns 404 for invalid application ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)

    const { GET } = await import('@/app/api/applications/[id]/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/applications/bad-id'),
      { params: Promise.resolve({ id: 'bad-id' }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 401 for unauthenticated user', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/applications/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(401)
  })
})

// =====================
// POST /api/applications/[id]/approve
// =====================
describe('POST /api/applications/[id]/approve', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('approves application successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.rpc.mockResolvedValue({
      data: {
        application_id: TEST_APPLICATION_ID,
        chat_room_id: TEST_CHAT_ROOM_ID,
        posting_company_id: POSTING_COMPANY_ID,
        applicant_company_id: APPLICANT_COMPANY_ID,
      },
      error: null,
    })
    supabaseMock.setResults([
      {
        data: [
          { id: POSTING_COMPANY_ID, name: '投稿建設', contact_info: '03-9876-5432' },
          { id: APPLICANT_COMPANY_ID, name: '応募建設', contact_info: '06-1234-5678' },
        ],
        error: null,
      },
    ])

    const { POST } = await import('@/app/api/applications/[id]/approve/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/approve`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.application.status).toBe('approved')
    expect(data.chatRoom.id).toBe(TEST_CHAT_ROOM_ID)
    expect(data.contactInfo.postingCompany.name).toBe('投稿建設')
    expect(data.contactInfo.applicantCompany.name).toBe('応募建設')
    expect(data.contactInfo.postingCompany.contactInfo).toBe('03-9876-5432')
  })

  it('returns 404 when application not found or not pending', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.rpc.mockResolvedValue({
      data: null,
      error: { message: 'Application not found or not pending' },
    })

    const { POST } = await import('@/app/api/applications/[id]/approve/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/approve`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 403 when not authorized', async () => {
    mockGetCurrentUser.mockResolvedValue(applicantUser)
    supabaseMock.rpc.mockResolvedValue({
      data: null,
      error: { message: 'Not authorized to approve this application' },
    })

    const { POST } = await import('@/app/api/applications/[id]/approve/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/approve`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 401 for unauthenticated user', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/applications/[id]/approve/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/approve`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 for phone unverified user', async () => {
    mockGetCurrentUser.mockResolvedValue(phoneUnverifiedUser)

    const { POST } = await import('@/app/api/applications/[id]/approve/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/approve`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 404 for invalid application ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)

    const { POST } = await import('@/app/api/applications/[id]/approve/route')
    const response = await POST(
      createPostRequest('http://localhost:3000/api/applications/bad-id/approve'),
      { params: Promise.resolve({ id: 'bad-id' }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 500 for unexpected RPC error', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.rpc.mockResolvedValue({
      data: null,
      error: { message: 'unexpected database error' },
    })

    const { POST } = await import('@/app/api/applications/[id]/approve/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/approve`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(500)
  })
})

// =====================
// POST /api/applications/[id]/reject
// =====================
describe('POST /api/applications/[id]/reject', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('rejects application successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    const rejectedApp = { ...mockPendingApplication, status: 'rejected' }
    supabaseMock.setResults([
      { data: mockPendingApplication, error: null },
      { data: mockProject, error: null },
      { data: rejectedApp, error: null },
    ])

    const { POST } = await import('@/app/api/applications/[id]/reject/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/reject`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.application.status).toBe('rejected')
  })

  it('returns 404 when application not found or not pending', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)
    supabaseMock.setResults([
      { data: null, error: null }, // application not found (not pending)
    ])

    const { POST } = await import('@/app/api/applications/[id]/reject/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/reject`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 403 when not project owner', async () => {
    mockGetCurrentUser.mockResolvedValue(applicantUser)
    supabaseMock.setResults([
      { data: mockPendingApplication, error: null },
      { data: mockProject, error: null }, // owned by POSTING_COMPANY_ID, not APPLICANT
    ])

    const { POST } = await import('@/app/api/applications/[id]/reject/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/reject`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 401 for unauthenticated user', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/applications/[id]/reject/route')
    const response = await POST(
      createPostRequest(`http://localhost:3000/api/applications/${TEST_APPLICATION_ID}/reject`),
      { params: Promise.resolve({ id: TEST_APPLICATION_ID }) }
    )

    expect(response.status).toBe(401)
  })

  it('returns 404 for invalid application ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(postingUser)

    const { POST } = await import('@/app/api/applications/[id]/reject/route')
    const response = await POST(
      createPostRequest('http://localhost:3000/api/applications/bad-id/reject'),
      { params: Promise.resolve({ id: 'bad-id' }) }
    )

    expect(response.status).toBe(404)
  })
})
