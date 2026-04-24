// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Mocks ---

const mockGetCurrentAdmin = vi.fn()
vi.mock('@/lib/auth/admin-session', () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
}))

// Queue-based Supabase mock
let resolveQueue: Array<{ count?: number | null; data: unknown; error: unknown }> = []
let resolveIndex = 0

function queueResponse(resp: { count?: number | null; data: unknown; error: unknown }) {
  resolveQueue.push(resp)
}

function queueJobPostingCounts(counts: {
  closed?: number
  published?: number
  rejected?: number
  total?: number
  underReview?: number
}) {
  queueResponse({ data: null, error: null, count: counts.underReview ?? 0 })
  queueResponse({ data: null, error: null, count: counts.published ?? 0 })
  queueResponse({ data: null, error: null, count: counts.rejected ?? 0 })
  queueResponse({ data: null, error: null, count: counts.closed ?? 0 })
  queueResponse({ data: null, error: null, count: counts.total ?? 0 })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = [
  'from', 'select', 'eq', 'neq', 'ilike', 'or', 'order',
  'update', 'insert', 'gt', 'lt', 'gte', 'lte', 'limit', 'like',
]
chainMethods.forEach((method) => {
  mockSupabaseChain[method] = vi.fn(() => mockSupabaseChain)
})

mockSupabaseChain.single = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

mockSupabaseChain.maybeSingle = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

mockSupabaseChain.then = function (
  resolve: (v: unknown) => unknown,
  reject?: (e: unknown) => unknown
) {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val).then(resolve, reject)
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockSupabaseChain,
}))

const mockCreateNotificationsForCompany = vi.fn().mockResolvedValue(undefined)
vi.mock('@/lib/notifications/service', () => ({
  createNotificationsForCompany: (...args: unknown[]) =>
    mockCreateNotificationsForCompany(...args),
}))

const mockSendLineNotification = vi.fn().mockResolvedValue(undefined)
vi.mock('@/lib/notifications/line-messaging', () => ({
  sendLineNotification: (...args: unknown[]) => mockSendLineNotification(...args),
}))

// --- Test data ---

const ADMIN_PAYLOAD = {
  admin_id: 'adm_SEED000000000000000001',
  email: 'admin@enjine.local',
  admin_role: 'super_admin' as const,
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 86400,
}

const mockJobPostingRow = {
  id: 'jpst_TEST000000000000000001',
  company_id: 'cmp_TEST000000000000000001',
  reference_number: 'JP-000001',
  title: 'テスト求人',
  description: '仕事内容の説明',
  state: '東京都',
  city: '渋谷区',
  station: '渋谷駅',
  salary: '月給300,000円',
  salary_type: 'monthly',
  salary_min_amount: 300000,
  salary_max_amount: null,
  job_type: 'full_time',
  benefits: '社会保険完備',
  insurance: '雇用保険、労災保険',
  prevent_smoke: '屋内禁煙',
  working_hours: '9:00-18:00',
  holiday: '土日祝',
  contract_period: '期間の定めなし',
  requirements: '要普通免許',
  headcount: 3,
  education: '不問',
  trial_period: '3ヶ月',
  business_contents: '建設事業',
  job_information: '職場の雰囲気が良い',
  image_urls: ['https://storage.example.com/img1.jpg'],
  is_featured: false,
  recommended_points: [],
  status: 'under_review',
  rejection_reason: null,
  published_at: null,
  expires_at: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

const mockCompanyRow = {
  id: 'cmp_TEST000000000000000001',
  name: 'テスト建設',
  address: '東京都渋谷区',
  status: 'active',
  strengths: '木造建築',
  specialties: 'リフォーム',
  business_category_large_codes: ['large_02'],
  business_category_small_codes: ['small_02_01'],
}

function createRequest(url: string, options?: RequestInit) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new NextRequest(new URL(url, 'http://localhost:3000'), options as any)
}

// ============================================================
// GET /api/admin/job-postings (list)
// ============================================================

describe('GET /api/admin/job-postings (list)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings')
    const res = await GET(req)
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
  })

  it('returns under_review job postings by default', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [{ ...mockJobPostingRow, companies: { name: 'テスト建設' } }],
      error: null,
    })
    queueJobPostingCounts({ underReview: 1, published: 2, rejected: 0, closed: 0, total: 3 })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.jobPostings).toHaveLength(1)
    expect(body.jobPostings[0].title).toBe('テスト求人')
    expect(body.jobPostings[0].companyName).toBe('テスト建設')
    expect(body.jobPostings[0].referenceNumber).toBe('JP-000001')
    expect(body.counts.underReview).toBe(1)
    expect(body.counts.published).toBe(2)
    expect(body.nextCursor).toBeNull()
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'under_review')
    expect(mockSupabaseChain.order).toHaveBeenCalledWith('updated_at', { ascending: true })
  })

  it('returns closed job postings when status=closed', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [{ ...mockJobPostingRow, status: 'closed', companies: { name: 'テスト建設' } }],
      error: null,
    })
    queueJobPostingCounts({ underReview: 0, published: 0, rejected: 0, closed: 1, total: 1 })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?status=closed')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'closed')
  })

  it('excludes draft when status=all', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [{ ...mockJobPostingRow, companies: { name: 'テスト建設' } }],
      error: null,
    })
    queueJobPostingCounts({ underReview: 1, published: 0, rejected: 0, closed: 0, total: 1 })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?status=all')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.neq).toHaveBeenCalledWith('status', 'draft')
  })

  it('returns counts including closed status', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueJobPostingCounts({ underReview: 2, published: 3, rejected: 1, closed: 2, total: 8 })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings')
    const res = await GET(req)
    const body = await res.json()
    expect(body.counts.underReview).toBe(2)
    expect(body.counts.published).toBe(3)
    expect(body.counts.rejected).toBe(1)
    expect(body.counts.closed).toBe(2)
    expect(body.counts.total).toBe(8)
  })

  it('rejects invalid status values', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?status=invalid_value')
    const res = await GET(req)

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('status must be one of: under_review, published, rejected, closed, all')
  })

  it('rejects malformed cursor input', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?cursor=bad-cursor')
    const res = await GET(req)

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('cursor must be a valid pagination cursor')
  })

  it('rejects invalid limit values', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?limit=0')
    const res = await GET(req)

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('limit must be at least 1')
  })

  it('combines search and cursor filters into a single or clause', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueJobPostingCounts({ underReview: 0, published: 0, rejected: 0, closed: 0, total: 0 })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest(
      '/api/admin/job-postings?query=渋谷&cursor=2026-03-13T00:00:00Z|jpst_TEST000000000000000001',
    )
    const res = await GET(req)

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalledTimes(1)
    expect(mockSupabaseChain.or).toHaveBeenCalledWith(
      'and(or(title.ilike.%22*渋谷*%22,companies.name.ilike.%22*渋谷*%22),or(updated_at.gt.2026-03-13T00:00:00Z,and(updated_at.eq.2026-03-13T00:00:00Z,id.gt.jpst_TEST000000000000000001)))',
    )
  })

  it('accepts offset-form cursor input', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueJobPostingCounts({ underReview: 0, published: 0, rejected: 0, closed: 0, total: 0 })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest(
      '/api/admin/job-postings?status=published&cursor=2026-03-13T00:00:00.123%2B00:00%7Cjpst_TEST000000000000000001',
    )
    const res = await GET(req)

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalledWith(
      'created_at.lt.2026-03-13T00:00:00.123+00:00,and(created_at.eq.2026-03-13T00:00:00.123+00:00,id.lt.jpst_TEST000000000000000001)',
    )
  })

  it('returns nextCursor when more items exist', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const items = Array.from({ length: 21 }, (_, i) => ({
      ...mockJobPostingRow,
      id: `jpst_TEST00000000000000000${String(i + 1).padStart(2, '0')}`,
      created_at: `2026-03-${String(i + 1).padStart(2, '0')}T00:00:00Z`,
      companies: { name: 'テスト建設' },
    }))
    queueResponse({ data: items, error: null })
    queueJobPostingCounts({ underReview: 21, published: 0, rejected: 0, closed: 0, total: 21 })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?limit=20')
    const res = await GET(req)
    const body = await res.json()
    expect(body.jobPostings).toHaveLength(20)
    expect(body.nextCursor).toBe('2026-03-13T00:00:00.000Z|jpst_TEST0000000000000000020')
  })

  it('applies query search filter', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueJobPostingCounts({ underReview: 0, published: 0, rejected: 0, closed: 0, total: 0 })
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?query=渋谷')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalled()
  })
})

describe('admin job posting proxy create routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('creates a published job posting for a target company', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { id: mockCompanyRow.id, name: mockCompanyRow.name, status: 'active' },
      error: null,
    })
    queueResponse({
      data: [{ id: 'usr_TARGET0000000000000001', role: 'admin', created_at: '2026-01-01T00:00:00Z' }],
      error: null,
    })
    queueResponse({
      data: null,
      error: null,
    })
    queueResponse({
      data: {
        ...mockJobPostingRow,
        company_id: mockCompanyRow.id,
        status: 'published',
        published_at: '2026-04-08T00:00:00Z',
      },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings', {
      method: 'POST',
      body: JSON.stringify({
        companyId: mockCompanyRow.id,
        status: 'published',
        title: mockJobPostingRow.title,
        description: mockJobPostingRow.description,
        state: mockJobPostingRow.state,
        city: mockJobPostingRow.city,
        station: mockJobPostingRow.station,
        salaryType: 'monthly',
        salaryMinAmount: 300000,
        salaryMaxAmount: null,
        jobType: mockJobPostingRow.job_type,
        benefits: mockJobPostingRow.benefits,
        insurance: mockJobPostingRow.insurance,
        preventSmoke: mockJobPostingRow.prevent_smoke,
        workingHours: mockJobPostingRow.working_hours,
        holiday: mockJobPostingRow.holiday,
        contractPeriod: mockJobPostingRow.contract_period,
        requirements: mockJobPostingRow.requirements,
        headcount: mockJobPostingRow.headcount,
        education: mockJobPostingRow.education,
        trialPeriod: mockJobPostingRow.trial_period,
        businessContents: mockJobPostingRow.business_contents,
        jobInformation: mockJobPostingRow.job_information,
        imageUrls: mockJobPostingRow.image_urls,
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(201)
    expect(mockSupabaseChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        company_id: mockCompanyRow.id,
        status: 'published',
        published_at: expect.any(String),
      }),
    )
  })

  it('promotes a draft job posting to published via admin patch route', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'draft' },
      error: null,
    })
    queueResponse({
      data: { status: 'active' },
      error: null,
    })
    queueResponse({
      data: {
        ...mockJobPostingRow,
        status: 'published',
        published_at: '2026-04-08T00:00:00Z',
      },
      error: null,
    })

    const { PATCH } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest(`/api/admin/job-postings/${mockJobPostingRow.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'published' }),
    })
    const res = await PATCH(req, {
      params: Promise.resolve({ id: mockJobPostingRow.id }),
    })

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'published',
        published_at: expect.any(String),
      }),
    )
  })

  it('updates featured metadata for a published job posting', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'published', is_featured: false, recommended_points: [] },
      error: null,
    })
    queueResponse({
      data: { ...mockJobPostingRow, status: 'published', is_featured: true, recommended_points: ['強み1', '強み2'] },
      error: null,
    })

    const { PATCH } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest(`/api/admin/job-postings/${mockJobPostingRow.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isFeatured: true, recommendedPoints: ['強み1', '強み2'] }),
    })
    const res = await PATCH(req, {
      params: Promise.resolve({ id: mockJobPostingRow.id }),
    })

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.update).toHaveBeenCalledWith({
      is_featured: true,
      recommended_points: ['強み1', '強み2'],
    })
  })

  it('rejects more than three recommended points', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { PATCH } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest(`/api/admin/job-postings/${mockJobPostingRow.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ recommendedPoints: ['1', '2', '3', '4'] }),
    })
    const res = await PATCH(req, {
      params: Promise.resolve({ id: mockJobPostingRow.id }),
    })

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain('最大3件')
  })

  it('rejects recommended points longer than 80 chars', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { PATCH } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest(`/api/admin/job-postings/${mockJobPostingRow.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ recommendedPoints: ['あ'.repeat(81)] }),
    })
    const res = await PATCH(req, {
      params: Promise.resolve({ id: mockJobPostingRow.id }),
    })

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain('各80文字以内')
  })

  it('keeps non-draft ordinary field updates blocked even after metadata support is added', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'published' },
      error: null,
    })

    const { PATCH } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest(`/api/admin/job-postings/${mockJobPostingRow.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: '更新タイトル' }),
    })
    const res = await PATCH(req, {
      params: Promise.resolve({ id: mockJobPostingRow.id }),
    })

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('管理画面の代理作成では下書きのみ更新できます')
  })
})

// ============================================================
// GET /api/admin/job-postings/[id] (detail)
// ============================================================

describe('GET /api/admin/job-postings/[id] (detail)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { GET } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST000000000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 for invalid prefixed ID', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { GET } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest('/api/admin/job-postings/invalid-id')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'invalid-id' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 404 when job posting not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { GET } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest('/api/admin/job-postings/jpst_NOTEXIST0000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'jpst_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns full job posting detail with company info', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: mockJobPostingRow, error: null })
    queueResponse({ data: mockCompanyRow, error: null })

    const { GET } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST000000000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.jobPosting.id).toBe('jpst_TEST000000000000000001')
    expect(body.jobPosting.title).toBe('テスト求人')
    expect(body.jobPosting.companyId).toBe('cmp_TEST000000000000000001')
    expect(body.jobPosting.company.name).toBe('テスト建設')
    expect(body.jobPosting.referenceNumber).toBe('JP-000001')
    expect(body.jobPosting.salary).toBe('月給300,000円')
    expect(body.jobPosting.jobType).toBe('full_time')
    expect(body.jobPosting.imageUrls).toEqual(['https://storage.example.com/img1.jpg'])
    expect(body.jobPosting.isFeatured).toBe(false)
    expect(body.jobPosting.recommendedPoints).toEqual([])
    expect(body.jobPosting.company.businessCategoryLargeCodes).toEqual(['large_02'])
    expect(body.jobPosting.company.businessCategorySmallCodes).toEqual(['small_02_01'])
  })
})

// ============================================================
// POST /api/admin/job-postings/[id]/approve
// ============================================================

describe('POST /api/admin/job-postings/[id]/approve', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/approve/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 for invalid prefixed ID', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/approve/route')
    const req = createRequest('/api/admin/job-postings/invalid/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'invalid' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when job posting is published', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'published' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/approve/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('approves under_review job posting and sends notifications', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: mockJobPostingRow, error: null })
    queueResponse({
      data: { ...mockJobPostingRow, status: 'published' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/approve/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.jobPosting.status).toBe('published')

    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'cmp_TEST000000000000000001',
        type: 'job_posting_approved',
      })
    )
  })

  it('returns 409 on optimistic lock conflict', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: mockJobPostingRow, error: null })
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/approve/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(409)
  })
})

// ============================================================
// POST /api/admin/job-postings/[id]/reject
// ============================================================

describe('POST /api/admin/job-postings/[id]/reject', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'test' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 400 when reason is missing', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason is required')
  })

  it('returns 400 when reason exceeds 1000 characters (multibyte)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const longReason = 'あ'.repeat(1001)
    const req = createRequest('/api/admin/job-postings/jpst_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: longReason }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason must be 1000 characters or less')
  })

  it('rejects under_review job posting with reason and sends notifications', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: mockJobPostingRow, error: null })
    queueResponse({
      data: { ...mockJobPostingRow, status: 'rejected', rejection_reason: '書類不備のため差し戻し' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '書類不備のため差し戻し' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.jobPosting.status).toBe('rejected')
    expect(body.jobPosting.rejectionReason).toBe('書類不備のため差し戻し')

    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'cmp_TEST000000000000000001',
        type: 'job_posting_rejected',
      })
    )
  })

  it('returns 409 on optimistic lock conflict', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: mockJobPostingRow, error: null })
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '不備あり' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(409)
  })
})

// ============================================================
// POST /api/admin/job-postings/[id]/close
// ============================================================

describe('POST /api/admin/job-postings/[id]/close', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/close/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/close', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 for invalid prefixed ID', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/close/route')
    const req = createRequest('/api/admin/job-postings/invalid/close', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'invalid' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when job posting is not published', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'under_review' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/close/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/close', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Job posting is not in published status')
  })

  it('closes published job posting successfully', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'published' },
      error: null,
    })
    queueResponse({
      data: { ...mockJobPostingRow, status: 'closed' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/close/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/close', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.jobPosting.status).toBe('closed')
  })

  it('returns 409 on optimistic lock conflict', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'published' },
      error: null,
    })
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/close/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/close', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(409)
  })
})
