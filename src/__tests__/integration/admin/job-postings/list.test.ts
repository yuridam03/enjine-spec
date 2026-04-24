// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Mocks ---

const mockGetCurrentAdmin = vi.fn()
vi.mock('@/lib/auth/admin-session', () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
}))

// Queue-based Supabase mock
let resolveQueue: Array<{ data: unknown; error: unknown }> = []
let resolveIndex = 0

function queueResponse(resp: { data: unknown; error: unknown }) {
  resolveQueue.push(resp)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = [
  'from', 'select', 'eq', 'neq', 'ilike', 'or', 'order',
  'update', 'insert', 'gt', 'lt', 'gte', 'lte', 'limit',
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

vi.mock('@/lib/notifications/service', () => ({
  createNotificationsForCompany: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/lib/notifications/line-messaging', () => ({
  sendLineNotification: vi.fn().mockResolvedValue(undefined),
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
  title: 'テスト求人',
  company_id: 'cmp_TEST000000000000000001',
  reference_number: 'JP-000001',
  state: '東京都',
  city: '渋谷区',
  salary: '月給300,000円',
  job_type: 'full_time',
  status: 'under_review',
  rejection_reason: null,
  published_at: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
  companies: { name: 'テスト建設' },
}

const mockCompanyRow = {
  id: 'cmp_TEST000000000000000001',
  name: 'テスト建設',
  address: '東京都渋谷区',
  status: 'active',
  strengths: '木造建築',
  specialties: 'リフォーム',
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
      data: [mockJobPostingRow],
      error: null,
    })
    queueResponse({
      data: [
        { status: 'under_review' },
        { status: 'published' },
        { status: 'published' },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.jobPostings).toHaveLength(1)
    expect(body.jobPostings[0].title).toBe('テスト求人')
    expect(body.jobPostings[0].companyName).toBe('テスト建設')
    expect(body.counts.underReview).toBe(1)
    expect(body.counts.published).toBe(2)
    expect(body.nextCursor).toBeNull()
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'under_review')
  })

  it('returns published job postings when status=published', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [{ ...mockJobPostingRow, status: 'published', companies: { name: 'テスト建設' } }],
      error: null,
    })
    queueResponse({
      data: [{ status: 'published' }],
      error: null,
    })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?status=published')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'published')
  })

  it('returns all job postings (excluding draft) when status=all', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [mockJobPostingRow],
      error: null,
    })
    queueResponse({
      data: [
        { status: 'under_review' },
        { status: 'published' },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?status=all')
    const res = await GET(req)
    expect(res.status).toBe(200)
    // Should apply neq('status', 'draft') instead of eq
    expect(mockSupabaseChain.neq).toHaveBeenCalledWith('status', 'draft')
  })

  it('falls back to under_review for invalid status', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?status=invalid_value')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'under_review')
  })

  it('falls back to default limit for invalid limit', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?limit=0')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.limit).toHaveBeenCalledWith(21)
  })

  it('falls back to first page for invalid cursor', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?cursor=invalid-cursor')
    const res = await GET(req)
    expect(res.status).toBe(200)
  })

  it('applies query search filter', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?query=渋谷')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalled()
  })

  it('returns counts excluding draft', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueResponse({
      data: [
        { status: 'under_review' },
        { status: 'under_review' },
        { status: 'published' },
        { status: 'published' },
        { status: 'published' },
        { status: 'rejected' },
        { status: 'closed' },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings')
    const res = await GET(req)
    const body = await res.json()
    expect(body.counts.underReview).toBe(2)
    expect(body.counts.published).toBe(3)
    expect(body.counts.rejected).toBe(1)
    expect(body.counts.closed).toBe(1)
    expect(body.counts.total).toBe(7)
  })

  it('does not include draft in counts', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    // counts query excludes draft via neq('status', 'draft')
    queueResponse({
      data: [
        { status: 'under_review' },
        { status: 'published' },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings')
    const res = await GET(req)
    const body = await res.json()
    // No draft count should be present
    expect(body.counts.total).toBe(2)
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
    queueResponse({
      data: [{ status: 'under_review' }],
      error: null,
    })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?limit=20')
    const res = await GET(req)
    const body = await res.json()
    expect(body.jobPostings).toHaveLength(20)
    expect(body.nextCursor).not.toBeNull()
  })

  it('returns companyName in list items', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [{ ...mockJobPostingRow, companies: { name: '株式会社テスト' } }],
      error: null,
    })
    queueResponse({ data: [{ status: 'under_review' }], error: null })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings')
    const res = await GET(req)
    const body = await res.json()
    expect(body.jobPostings[0].companyName).toBe('株式会社テスト')
  })

  it('searches by title', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [{ ...mockJobPostingRow, title: '大工募集', companies: { name: 'テスト建設' } }],
      error: null,
    })
    queueResponse({ data: [{ status: 'under_review' }], error: null })

    const { GET } = await import('@/app/api/admin/job-postings/route')
    const req = createRequest('/api/admin/job-postings?query=大工')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalled()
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
    const fullRow = {
      ...mockJobPostingRow,
      description: '仕事内容の説明',
      station: '渋谷駅',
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
      image_urls: ['https://example.com/img1.jpg'],
      expires_at: null,
    }
    // Remove companies from fullRow (not part of detail row)
    const { companies: _c, ...detailRow } = fullRow
    queueResponse({ data: detailRow, error: null })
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
    expect(body.jobPosting.company.address).toBe('東京都渋谷区')
    expect(body.jobPosting.imageUrls).toEqual(['https://example.com/img1.jpg'])
  })

  it('returns all statuses (admin can view any status including draft)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const draftRow = {
      id: 'jpst_TEST000000000000000001',
      title: 'テスト求人',
      company_id: 'cmp_TEST000000000000000001',
      reference_number: 'JP-000001',
      description: '説明',
      state: '東京都',
      city: '渋谷区',
      station: null,
      salary: '月給300,000円',
      job_type: 'full_time',
      benefits: '社保完備',
      insurance: '雇用保険',
      prevent_smoke: '屋内禁煙',
      working_hours: '9:00-18:00',
      holiday: '土日祝',
      contract_period: '期間の定めなし',
      requirements: null,
      headcount: null,
      education: null,
      trial_period: null,
      business_contents: null,
      job_information: null,
      image_urls: null,
      status: 'draft',
      rejection_reason: null,
      published_at: null,
      expires_at: null,
      created_at: '2026-03-13T00:00:00Z',
      updated_at: '2026-03-13T00:00:00Z',
    }
    queueResponse({ data: draftRow, error: null })
    queueResponse({ data: mockCompanyRow, error: null })

    const { GET } = await import('@/app/api/admin/job-postings/[id]/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST000000000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.jobPosting.status).toBe('draft')
  })
})
