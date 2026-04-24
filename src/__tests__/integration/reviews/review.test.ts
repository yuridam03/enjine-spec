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
    'or',
    'gt',
    'lt',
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

vi.mock('@/lib/id', () => ({
  generatePrefixedId: vi.fn(() => 'rev_TEST000000000000000001'),
  ID_PREFIXES: { review: 'rev' },
  isValidPrefixedId: (value: string, prefix?: string) => {
    const regex = /^[a-z]{3,4}_[A-Za-z0-9]{22}$/
    if (!regex.test(value)) return false
    if (prefix && !value.startsWith(prefix + '_')) return false
    return true
  },
}))

// --- Test data ---
const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000002'
const TEST_PROJECT_ID = 'prj_TEST000000000000000001'
const TEST_REVIEW_ID = 'rev_TEST000000000000000001'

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

const validReviewBody = {
  projectId: TEST_PROJECT_ID,
  targetCompanyId: OTHER_COMPANY_ID,
  rating: 5,
  comment: 'Excellent work!',
}

const mockClosedProject = {
  id: TEST_PROJECT_ID,
  company_id: TEST_COMPANY_ID,
  title: 'テスト案件',
  status: 'closed',
}

const mockClosedProjectOtherOwner = {
  id: TEST_PROJECT_ID,
  company_id: OTHER_COMPANY_ID,
  title: 'テスト案件',
  status: 'closed',
}

const mockPublishedProject = {
  id: TEST_PROJECT_ID,
  company_id: TEST_COMPANY_ID,
  title: 'テスト案件',
  status: 'published',
}

const mockReviewRow = {
  id: TEST_REVIEW_ID,
  project_id: TEST_PROJECT_ID,
  reviewer_company_id: TEST_COMPANY_ID,
  target_company_id: OTHER_COMPANY_ID,
  rating: 5,
  comment: 'Excellent work!',
  created_at: '2026-03-14T00:00:00Z',
}

// --- Helpers ---
function createPostRequest(body: object) {
  return new NextRequest('http://localhost:3000/api/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

// =====================
// POST /api/reviews
// =====================
describe('POST /api/reviews', () => {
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

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue(phoneUnverifiedUser)

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Phone verification required')
  })

  it('returns 403 for user without company', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Company membership required')
  })

  it('returns 400 for invalid JSON body', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/reviews/route')
    const request = new NextRequest('http://localhost:3000/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not valid json{{{',
    })
    const response = await POST(request)
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Invalid JSON')
  })

  it('returns 400 for invalid projectId format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({ ...validReviewBody, projectId: 'bad-id' }))
    expect(response.status).toBe(400)
  })

  it('returns 400 for invalid targetCompanyId format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({ ...validReviewBody, targetCompanyId: 'bad' }))
    expect(response.status).toBe(400)
  })

  it('returns 400 for rating out of range (0)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({ ...validReviewBody, rating: 0 }))
    expect(response.status).toBe(400)
  })

  it('returns 400 for rating out of range (6)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({ ...validReviewBody, rating: 6 }))
    expect(response.status).toBe(400)
  })

  it('returns 400 for non-integer rating (3.5)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({ ...validReviewBody, rating: 3.5 }))
    expect(response.status).toBe(400)
  })

  it('returns 400 for comment exceeding 1000 characters', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({
      ...validReviewBody,
      comment: 'あ'.repeat(1001),
    }))
    expect(response.status).toBe(400)
  })

  it('returns 404 for non-existent project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } }, // project not found
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(404)
    const data = await response.json()
    expect(data.error).toContain('Project not found')
  })

  it('returns 400 for non-closed project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockPublishedProject, error: null }, // project is published, not closed
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('closed')
  })

  it('returns 400 for self-review', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null }, // project owned by TEST_COMPANY
    ])

    const { POST } = await import('@/app/api/reviews/route')
    // Try to review own company
    const response = await POST(createPostRequest({
      ...validReviewBody,
      targetCompanyId: TEST_COMPANY_ID,
    }))
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('own company')
  })

  it('returns 403 when reviewer is not involved in project', async () => {
    // Reviewer company is neither owner nor approved applicant
    const thirdCompanyUser = {
      ...authenticatedUser,
      company_id: 'cmp_SEED000000000000000003',
    }
    mockGetCurrentUser.mockResolvedValue(thirdCompanyUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },      // project owned by TEST_COMPANY
      { data: null, error: null },                    // no approved application found
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Not involved')
  })

  it('returns 400 when target company is not involved in project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const uninvolvedTarget = 'cmp_SEED000000000000000099'
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },       // project owned by TEST_COMPANY (reviewer is owner)
      // skip reviewer involvement check since reviewer is project owner
      { data: null, error: null },                    // target not an approved applicant
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({
      ...validReviewBody,
      targetCompanyId: uninvolvedTarget,
    }))
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Target company is not involved')
  })

  it('returns 409 for duplicate review', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },       // project
      // reviewer is project owner, skip involvement check
      { data: { id: 'apl_TEST000000000000000001' }, error: null }, // target is approved applicant
      { data: { id: TEST_REVIEW_ID }, error: null },  // existing review found
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(409)
    const data = await response.json()
    expect(data.error).toContain('Already reviewed')
  })

  it('creates review successfully (project owner reviews applicant)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },       // project (owned by TEST_COMPANY)
      // reviewer is project owner
      { data: { id: 'apl_TEST000000000000000001' }, error: null }, // target is approved applicant
      { data: null, error: null },                    // no existing review
      { data: mockReviewRow, error: null },           // insert success
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(201)
    const data = await response.json()
    expect(data.review).toBeDefined()
    expect(data.review.id).toBe(TEST_REVIEW_ID)
    expect(data.review.projectId).toBe(TEST_PROJECT_ID)
    expect(data.review.reviewerCompanyId).toBe(TEST_COMPANY_ID)
    expect(data.review.targetCompanyId).toBe(OTHER_COMPANY_ID)
    expect(data.review.rating).toBe(5)
    expect(data.review.comment).toBe('Excellent work!')
  })

  it('creates review successfully (approved applicant reviews project owner)', async () => {
    // User's company is an approved applicant, reviewing the project owner
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockClosedProjectOtherOwner, error: null }, // project owned by OTHER_COMPANY
      { data: { id: 'apl_TEST000000000000000001' }, error: null }, // reviewer is approved applicant
      // target is project owner, skip target involvement check
      { data: null, error: null },                    // no existing review
      { data: { ...mockReviewRow, target_company_id: OTHER_COMPANY_ID }, error: null }, // insert
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({
      ...validReviewBody,
      targetCompanyId: OTHER_COMPANY_ID,
    }))
    expect(response.status).toBe(201)
  })

  it('creates review with null comment', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },
      { data: { id: 'apl_TEST000000000000000001' }, error: null },
      { data: null, error: null },
      { data: { ...mockReviewRow, comment: null }, error: null },
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({
      ...validReviewBody,
      comment: null,
    }))
    expect(response.status).toBe(201)
    const data = await response.json()
    expect(data.review.comment).toBeNull()
  })

  it('handles UNIQUE constraint violation (race condition)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },
      { data: { id: 'apl_TEST000000000000000001' }, error: null },
      { data: null, error: null },
      { data: null, error: { code: '23505', message: 'unique violation' } },
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(409)
  })

  it('returns 500 for unexpected DB error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },
      { data: { id: 'apl_TEST000000000000000001' }, error: null },
      { data: null, error: null },
      { data: null, error: { code: 'XXXXX', message: 'unexpected' } },
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest(validReviewBody))
    expect(response.status).toBe(500)
  })

  it('returns 400 when approved applicant tries to review another applicant (opposite side rule)', async () => {
    // User is an approved applicant, trying to review another approved applicant (not the project owner)
    const THIRD_COMPANY_ID = 'cmp_SEED000000000000000003'
    mockGetCurrentUser.mockResolvedValue(authenticatedUser) // TEST_COMPANY
    supabaseMock.setResults([
      { data: mockClosedProjectOtherOwner, error: null }, // project owned by OTHER_COMPANY
      { data: { id: 'apl_TEST000000000000000001' }, error: null }, // reviewer is approved applicant
      // target is NOT the project owner → opposite side rule violation
    ])

    const { POST } = await import('@/app/api/reviews/route')
    const response = await POST(createPostRequest({
      ...validReviewBody,
      targetCompanyId: THIRD_COMPANY_ID,
    }))
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Target company is not involved')
  })

  it('sends notification to target company on success', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },
      { data: { id: 'apl_TEST000000000000000001' }, error: null },
      { data: null, error: null },
      { data: mockReviewRow, error: null },
    ])

    const { POST } = await import('@/app/api/reviews/route')
    await POST(createPostRequest(validReviewBody))

    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith({
      companyId: OTHER_COMPANY_ID,
      type: 'review_received',
      title: 'レビューが投稿されました',
      body: expect.stringContaining('テスト案件'),
      referenceId: TEST_REVIEW_ID,
    })
  })
})

// =====================
// GET /api/companies/[id]/reviews
// =====================
function createGetRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

describe('GET /api/companies/[id]/reviews', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/companies/[id]/reviews/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/companies/${TEST_COMPANY_ID}/reviews`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )
    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue(phoneUnverifiedUser)

    const { GET } = await import('@/app/api/companies/[id]/reviews/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/companies/${TEST_COMPANY_ID}/reviews`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )
    expect(response.status).toBe(403)
  })

  it('returns 404 for invalid company ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/companies/[id]/reviews/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/companies/bad-id/reviews'),
      { params: Promise.resolve({ id: 'bad-id' }) }
    )
    expect(response.status).toBe(404)
  })

  it('returns 404 for non-existent company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } }, // company not found
    ])

    const { GET } = await import('@/app/api/companies/[id]/reviews/route')
    const nonExistentId = 'cmp_SEED000000000000000099'
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/companies/${nonExistentId}/reviews`),
      { params: Promise.resolve({ id: nonExistentId }) }
    )
    expect(response.status).toBe(404)
  })

  it('returns empty reviews list when no reviews exist', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_COMPANY_ID, average_rating: 0 }, error: null }, // company exists
      { data: [], error: null },    // no reviews
      { data: null, error: null },  // count query (will be used as { count: 0 })
    ])

    const { GET } = await import('@/app/api/companies/[id]/reviews/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/companies/${TEST_COMPANY_ID}/reviews`),
      { params: Promise.resolve({ id: TEST_COMPANY_ID }) }
    )
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.reviews).toEqual([])
    expect(data.nextCursor).toBeNull()
    expect(data.averageRating).toBe(0)
    expect(data.totalReviewCount).toBe(0)
  })

  it('returns reviews with company names and project titles', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_COMPANY_ID, average_rating: 4.5 }, error: null }, // company
      { data: [mockReviewRow], error: null }, // reviews
      { data: [{ id: TEST_COMPANY_ID, name: 'テスト企業A', logo_url: null }], error: null }, // reviewer companies
      { data: [{ id: TEST_PROJECT_ID, title: 'テスト案件' }], error: null }, // projects
      { data: null, error: null }, // count (totalReviewCount)
    ])

    const { GET } = await import('@/app/api/companies/[id]/reviews/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/companies/${OTHER_COMPANY_ID}/reviews`),
      { params: Promise.resolve({ id: OTHER_COMPANY_ID }) }
    )
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.reviews).toHaveLength(1)
    expect(data.reviews[0].reviewerCompanyName).toBe('テスト企業A')
    expect(data.reviews[0].projectTitle).toBe('テスト案件')
    expect(data.averageRating).toBe(4.5)
  })

  it('handles pagination with cursor', async () => {
    // Create 3 reviews, limit=2 to test nextCursor
    const reviews = [
      { ...mockReviewRow, id: 'rev_TEST000000000000000001', created_at: '2026-03-14T03:00:00Z' },
      { ...mockReviewRow, id: 'rev_TEST000000000000000002', created_at: '2026-03-14T02:00:00Z' },
      { ...mockReviewRow, id: 'rev_TEST000000000000000003', created_at: '2026-03-14T01:00:00Z' },
    ]
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: { id: TEST_COMPANY_ID, average_rating: 4.0 }, error: null },
      { data: reviews, error: null }, // 3 reviews (limit+1 means hasMore)
      { data: [{ id: TEST_COMPANY_ID, name: 'テスト企業', logo_url: null }], error: null },
      { data: [{ id: TEST_PROJECT_ID, title: 'テスト案件' }], error: null },
      { data: null, error: null },
    ])

    const { GET } = await import('@/app/api/companies/[id]/reviews/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/companies/${OTHER_COMPANY_ID}/reviews?limit=2`),
      { params: Promise.resolve({ id: OTHER_COMPANY_ID }) }
    )
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.reviews).toHaveLength(2)
    expect(data.nextCursor).toBeTruthy()
  })
})

// =====================
// GET /api/projects/[id]/review-status
// =====================
describe('GET /api/projects/[id]/review-status', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/review-status`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )
    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue(phoneUnverifiedUser)

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/review-status`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )
    expect(response.status).toBe(403)
  })

  it('returns 403 for user without company', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/review-status`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )
    expect(response.status).toBe(403)
  })

  it('returns 404 for invalid project ID format', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/bad-id/review-status'),
      { params: Promise.resolve({ id: 'bad-id' }) }
    )
    expect(response.status).toBe(404)
  })

  it('returns 404 for non-existent project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } },
    ])

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const nonExistentId = 'prj_TEST000000000000000099'
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${nonExistentId}/review-status`),
      { params: Promise.resolve({ id: nonExistentId }) }
    )
    expect(response.status).toBe(404)
  })

  it('returns 403 for user not involved in project', async () => {
    const thirdCompanyUser = {
      ...authenticatedUser,
      company_id: 'cmp_SEED000000000000000003',
    }
    mockGetCurrentUser.mockResolvedValue(thirdCompanyUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },  // project owned by TEST_COMPANY
      { data: null, error: null },                // no approved application
    ])

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/review-status`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )
    expect(response.status).toBe(403)
  })

  it('returns canReview=true for closed project, project owner, not yet reviewed', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser) // TEST_COMPANY is project owner
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },          // project
      // reviewer is owner, skip involvement check
      { data: null, error: null },                       // no existing review
      { data: [{ applicant_company_id: OTHER_COMPANY_ID }], error: null }, // approved applicants
      { data: [{ id: OTHER_COMPANY_ID, name: '相手企業' }], error: null }, // target companies
    ])

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/review-status`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.canReview).toBe(true)
    expect(data.hasReviewed).toBe(false)
    expect(data.existingReview).toBeNull()
    expect(data.eligibleTargets).toHaveLength(1)
    expect(data.eligibleTargets[0].id).toBe(OTHER_COMPANY_ID)
    expect(data.projectStatus).toBe('closed')
  })

  it('returns canReview=true for closed project, approved applicant, not yet reviewed', async () => {
    // User is an approved applicant
    const applicantUser = {
      ...authenticatedUser,
      company_id: OTHER_COMPANY_ID,
    }
    mockGetCurrentUser.mockResolvedValue(applicantUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },          // project owned by TEST_COMPANY
      { data: { id: 'apl_TEST000000000000000001' }, error: null }, // approved application
      { data: null, error: null },                       // no existing review
      { data: { id: TEST_COMPANY_ID, name: '案件投稿企業' }, error: null }, // owner company
    ])

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/review-status`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.canReview).toBe(true)
    expect(data.eligibleTargets).toHaveLength(1)
    expect(data.eligibleTargets[0].id).toBe(TEST_COMPANY_ID)
  })

  it('returns canReview=false, hasReviewed=true when already reviewed', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockClosedProject, error: null },
      { data: mockReviewRow, error: null },              // existing review found
      { data: { name: '相手企業' }, error: null },       // target company name
    ])

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/review-status`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.canReview).toBe(false)
    expect(data.hasReviewed).toBe(true)
    expect(data.existingReview).toBeDefined()
    expect(data.existingReview.rating).toBe(5)
  })

  it('returns canReview=false for published (non-closed) project', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockPublishedProject, error: null },       // not closed
      { data: null, error: null },                       // no existing review
    ])

    const { GET } = await import('@/app/api/projects/[id]/review-status/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}/review-status`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.canReview).toBe(false)
    expect(data.projectStatus).toBe('published')
  })
})
