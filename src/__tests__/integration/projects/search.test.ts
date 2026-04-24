/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Supabase mock ---
function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown; count?: number | null }[] = []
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
    'gte',
    'lt',
    'lte',
    'limit',
    'order',
    'contains',
    'ilike',
    'or',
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
    setResults(r: { data: unknown; error: unknown; count?: number | null }[]) {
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
const OTHER_COMPANY_ID = 'cmp_SEED000000000000000002'
const TEST_PROJECT_ID = 'prj_TEST000000000000000001'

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

const provisionalCompanyUser = {
  ...authenticatedUser,
  company_id: 'cmp_PROVISIONAL0000000001',
}

const mockPublishedProject = {
  id: TEST_PROJECT_ID,
  company_id: OTHER_COMPANY_ID,
  created_by_user_id: 'usr_SEED000000000000000002',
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
  status: 'published',
  rejection_reason: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
  company: { id: OTHER_COMPANY_ID, name: 'テスト建設株式会社' },
}

const mockProject2 = {
  ...mockPublishedProject,
  id: 'prj_TEST000000000000000002',
  title: '基礎工事',
  required_job_categories: ['土工'],
  location: '大阪府大阪市',
  compensation: '日給25,000円',
  created_at: '2026-03-12T00:00:00Z',
}

const mockProject3 = {
  ...mockPublishedProject,
  id: 'prj_TEST000000000000000003',
  title: '内装工事',
  required_job_categories: ['大工'],
  location: '東京都渋谷区',
  compensation: '応相談',
  created_at: '2026-03-11T00:00:00Z',
}

const mockDetailProjectWithCompany = {
  ...mockPublishedProject,
  company: {
    id: OTHER_COMPANY_ID,
    name: 'テスト建設株式会社',
    address: '東京都新宿区西新宿1-1-1',
    strengths: '高品質な施工',
    specialties: '外壁塗装',
    logo_url: 'https://example.com/logo.png',
    photo_urls: ['https://example.com/photo1.jpg'],
    average_rating: 4.5,
    identity_verification_status: 'verified',
    anti_social_check_status: 'verified',
    referral_badge: 'gold',
  },
}

// --- Helpers ---
function createGetRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

// =====================
// GET /api/projects/search
// =====================
describe('GET /api/projects/search', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns published projects without filters (newest sort)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    // data query result, then count query result
    supabaseMock.setResults([
      { data: [mockPublishedProject, mockProject2], error: null },
      { data: null, error: null, count: 2 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search')
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.projects).toHaveLength(2)
    expect(data.nextCursor).toBeNull()
    expect(data.totalCount).toBe(2)
    expect(data.projects[0].title).toBe('外壁塗装工事')
    expect(data.projects[0].companyName).toBe('テスト建設株式会社')

    // Verify status=published filter is applied
    const statusCalls = supabaseMock.calls.filter(
      (c) => c.method === 'eq' && c.args[0] === 'status' && c.args[1] === 'published'
    )
    expect(statusCalls.length).toBeGreaterThanOrEqual(1)

    const selectCalls = supabaseMock.calls.filter((c) => c.method === 'select')
    expect(selectCalls.some((c) => String(c.args[0]).includes('company:companies!inner'))).toBe(true)

    const verifiedOrCalls = supabaseMock.calls.filter(
      (c) => c.method === 'or' && (c.args[1] as { referencedTable?: string } | undefined)?.referencedTable === 'companies',
    )
    expect(verifiedOrCalls.length).toBeGreaterThanOrEqual(1)
  })

  it('disables verified-only filtering when verifiedOnly=false is passed', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject, mockProject2], error: null },
      { data: null, error: null, count: 2 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search?verifiedOnly=false')
    )

    expect(response.status).toBe(200)

    const selectCalls = supabaseMock.calls.filter((c) => c.method === 'select')
    expect(selectCalls.some((c) => String(c.args[0]).includes('company:companies(id, name)'))).toBe(true)

    const verifiedOrCalls = supabaseMock.calls.filter(
      (c) => c.method === 'or' && (c.args[1] as { referencedTable?: string } | undefined)?.referencedTable === 'companies',
    )
    expect(verifiedOrCalls).toHaveLength(0)
  })

  it('applies jobCategory filter (contains)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject], error: null },
      { data: null, error: null, count: 1 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    await GET(
      createGetRequest('http://localhost:3000/api/projects/search?jobCategory=塗装工')
    )

    const containsCalls = supabaseMock.calls.filter(
      (c) => c.method === 'contains' && c.args[0] === 'required_job_categories'
    )
    expect(containsCalls.length).toBeGreaterThanOrEqual(1)
    expect(containsCalls[0].args[1]).toEqual(['塗装工'])
  })

  it('applies location filter (ilike)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject], error: null },
      { data: null, error: null, count: 1 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    await GET(
      createGetRequest('http://localhost:3000/api/projects/search?location=東京都')
    )

    const ilikeCalls = supabaseMock.calls.filter(
      (c) => c.method === 'ilike' && c.args[0] === 'location'
    )
    expect(ilikeCalls.length).toBeGreaterThanOrEqual(1)
    expect(ilikeCalls[0].args[1]).toBe('%東京都%')
  })

  it('applies compensation filter (app-layer)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    // project with 18,000 and project with 25,000
    supabaseMock.setResults([
      { data: [mockPublishedProject, mockProject2], error: null },
      { data: null, error: null, count: 2 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search?compensationMin=20000')
    )

    const data = await response.json()
    // Only project2 (25,000) should pass the filter
    expect(data.projects).toHaveLength(1)
    expect(data.projects[0].title).toBe('基礎工事')
  })

  it('includes unparseable compensation in results', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockProject3], error: null }, // "応相談"
      { data: null, error: null, count: 1 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search?compensationMin=15000')
    )

    const data = await response.json()
    // "応相談" cannot be parsed → not excluded
    expect(data.projects).toHaveLength(1)
    expect(data.projects[0].title).toBe('内装工事')
  })

  it('applies date range filter (period overlap)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject], error: null },
      { data: null, error: null, count: 1 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    await GET(
      createGetRequest('http://localhost:3000/api/projects/search?dateFrom=2026-04-01&dateTo=2026-06-30')
    )

    // end_date >= dateFrom (gte)
    const gteCalls = supabaseMock.calls.filter(
      (c) => c.method === 'gte' && c.args[0] === 'end_date'
    )
    expect(gteCalls.length).toBeGreaterThanOrEqual(1)
    expect(gteCalls[0].args[1]).toBe('2026-04-01')

    // start_date <= dateTo (lte)
    const lteCalls = supabaseMock.calls.filter(
      (c) => c.method === 'lte' && c.args[0] === 'start_date'
    )
    expect(lteCalls.length).toBeGreaterThanOrEqual(1)
    expect(lteCalls[0].args[1]).toBe('2026-06-30')
  })

  it('sorts by compensation_desc', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockProject2, mockPublishedProject], error: null },
      { data: null, error: null, count: 2 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    await GET(
      createGetRequest('http://localhost:3000/api/projects/search?sort=compensation_desc')
    )

    const orderCalls = supabaseMock.calls.filter(
      (c) => c.method === 'order' && c.args[0] === 'compensation'
    )
    expect(orderCalls.length).toBeGreaterThanOrEqual(1)
    expect(orderCalls[0].args[1]).toEqual({ ascending: false })
  })

  it('sorts by recommended (information_richness_score)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject, mockProject2], error: null },
      { data: null, error: null, count: 2 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    await GET(createGetRequest('http://localhost:3000/api/projects/search?sort=recommended'))

    const orderCalls = supabaseMock.calls.filter(
      (c) => c.method === 'order' && c.args[0] === 'information_richness_score',
    )
    expect(orderCalls.length).toBeGreaterThanOrEqual(1)
    expect(orderCalls[0].args[1]).toEqual({ ascending: false })
  })

  it('handles cursor pagination when sort is recommended', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      {
        data: { information_richness_score: 1200, id: TEST_PROJECT_ID },
        error: null,
      },
      { data: [mockProject2], error: null },
      { data: null, error: null, count: 3 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest(
        `http://localhost:3000/api/projects/search?sort=recommended&cursor=${TEST_PROJECT_ID}`,
      ),
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.projects).toHaveLength(1)
    const orCalls = supabaseMock.calls.filter((c) => c.method === 'or')
    expect(orCalls.length).toBeGreaterThanOrEqual(1)
    expect(String(orCalls[orCalls.length - 1].args[0])).toContain('information_richness_score')
  })

  it('handles pagination with nextCursor', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    // Return limit+1 items (3 items for limit=2)
    supabaseMock.setResults([
      { data: [mockPublishedProject, mockProject2, mockProject3], error: null },
      { data: null, error: null, count: 3 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search?limit=2')
    )

    const data = await response.json()
    expect(data.projects).toHaveLength(2)
    expect(data.nextCursor).toBe('prj_TEST000000000000000002')
  })

  it('returns null nextCursor on last page', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject], error: null },
      { data: null, error: null, count: 1 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search')
    )

    const data = await response.json()
    expect(data.nextCursor).toBeNull()
  })

  it('handles cursor pagination with cursor param', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    // cursor project lookup, then data query, then count query
    supabaseMock.setResults([
      { data: { created_at: '2026-03-13T00:00:00Z', compensation: '日給18,000円', id: TEST_PROJECT_ID }, error: null },
      { data: [mockProject2], error: null },
      { data: null, error: null, count: 3 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/search?cursor=${TEST_PROJECT_ID}`)
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.projects).toHaveLength(1)

    // Verify .or() was called for cursor pagination
    const orCalls = supabaseMock.calls.filter((c) => c.method === 'or')
    expect(orCalls.length).toBeGreaterThanOrEqual(1)
  })

  it('skips cursor condition when cursor project not found', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    // cursor lookup returns null (deleted), then data query, then count query
    supabaseMock.setResults([
      { data: null, error: { message: 'not found' } },
      { data: [mockPublishedProject, mockProject2], error: null },
      { data: null, error: null, count: 2 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/search?cursor=prj_DELETED00000000000001`)
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    // Should return from beginning (no cursor condition applied)
    expect(data.projects).toHaveLength(2)
  })

  it('returns totalCount correctly', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject], error: null },
      { data: null, error: null, count: 42 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search')
    )

    const data = await response.json()
    expect(data.totalCount).toBe(42)
  })

  it('returns 401 for unauthenticated request', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search')
    )

    expect(response.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...authenticatedUser,
      phone_verified: false,
    })

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search')
    )

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Phone verification required')
  })

  it('allows provisional company user to search (read-only)', async () => {
    mockGetCurrentUser.mockResolvedValue(provisionalCompanyUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject], error: null },
      { data: null, error: null, count: 1 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search')
    )

    expect(response.status).toBe(200)
  })

  it('allows user without company to search', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject], error: null },
      { data: null, error: null, count: 1 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search')
    )

    expect(response.status).toBe(200)
  })

  it('returns 500 on DB error', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: null, error: { message: 'DB error' } },
      { data: null, error: null, count: 0 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    const response = await GET(
      createGetRequest('http://localhost:3000/api/projects/search')
    )

    expect(response.status).toBe(500)
  })

  it('applies multiple filters (compound)', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: [mockPublishedProject], error: null },
      { data: null, error: null, count: 1 },
    ])

    const { GET } = await import('@/app/api/projects/search/route')
    await GET(
      createGetRequest(
        'http://localhost:3000/api/projects/search?jobCategory=塗装工&location=東京都&dateFrom=2026-04-01'
      )
    )

    const containsCalls = supabaseMock.calls.filter((c) => c.method === 'contains')
    const ilikeCalls = supabaseMock.calls.filter((c) => c.method === 'ilike')
    const gteCalls = supabaseMock.calls.filter(
      (c) => c.method === 'gte' && c.args[0] === 'end_date'
    )

    expect(containsCalls.length).toBeGreaterThanOrEqual(1)
    expect(ilikeCalls.length).toBeGreaterThanOrEqual(1)
    expect(gteCalls.length).toBeGreaterThanOrEqual(1)
  })
})

// =====================
// GET /api/projects/[id] — extended with company profile
// =====================
describe('GET /api/projects/[id] — with company profile', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    supabaseMock.reset()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('returns published project with company profile for other company user', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockDetailProjectWithCompany, error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.title).toBe('外壁塗装工事')
    expect(data.project.company).toBeDefined()
    expect(data.project.company.name).toBe('テスト建設株式会社')
    expect(data.project.company.address).toBe('東京都新宿区西新宿1-1-1')
    expect(data.project.company.averageRating).toBe(4.5)
    expect(data.project.company.identityVerificationStatus).toBe('verified')
  })

  it('returns published project for user without company', async () => {
    mockGetCurrentUser.mockResolvedValue(noCompanyUser)
    supabaseMock.setResults([
      { data: mockDetailProjectWithCompany, error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.company).toBeDefined()
  })

  it('returns 404 for non-published project from other company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const draftProject = {
      ...mockDetailProjectWithCompany,
      status: 'draft',
    }
    supabaseMock.setResults([
      { data: draftProject, error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns own company project (any status) with company info', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const ownProject = {
      ...mockDetailProjectWithCompany,
      company_id: TEST_COMPANY_ID,
      status: 'draft',
      company: { ...mockDetailProjectWithCompany.company, id: TEST_COMPANY_ID },
    }
    supabaseMock.setResults([
      { data: ownProject, error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.project.company).toBeDefined()
  })

  it('returns 404 for under_review project from other company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const underReviewProject = {
      ...mockDetailProjectWithCompany,
      status: 'under_review',
    }
    supabaseMock.setResults([
      { data: underReviewProject, error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(404)
  })

  it('returns 404 for closed project from other company', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const closedProject = {
      ...mockDetailProjectWithCompany,
      status: 'closed',
    }
    supabaseMock.setResults([
      { data: closedProject, error: null },
    ])

    const { GET } = await import('@/app/api/projects/[id]/route')
    const response = await GET(
      createGetRequest(`http://localhost:3000/api/projects/${TEST_PROJECT_ID}`),
      { params: Promise.resolve({ id: TEST_PROJECT_ID }) }
    )

    expect(response.status).toBe(404)
  })
})
