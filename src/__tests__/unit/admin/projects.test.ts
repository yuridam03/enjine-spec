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

function queueProjectCounts(counts: {
  published?: number
  rejected?: number
  total?: number
  underReview?: number
}) {
  queueResponse({ data: null, error: null, count: counts.underReview ?? 0 })
  queueResponse({ data: null, error: null, count: counts.published ?? 0 })
  queueResponse({ data: null, error: null, count: counts.rejected ?? 0 })
  queueResponse({ data: null, error: null, count: counts.total ?? 0 })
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

const mockProjectRow = {
  id: 'prj_TEST000000000000000001',
  company_id: 'cmp_TEST000000000000000001',
  created_by_user_id: 'usr_TEST000000000000000001',
  title: 'テスト案件',
  description: '案件の説明文',
  required_job_categories: ['大工', '鳶'],
  required_headcount: 5,
  location: '東京都渋谷区',
  start_date: '2026-04-01',
  end_date: '2026-06-30',
  recruitment_deadline: null,
  building_type: null,
  construction_scope_new_or_renovation: null,
  construction_scope_private_or_public: null,
  payment_schedule: null,
  listing_paused: false,
  compensation: '日給15,000円〜',
  required_qualifications: ['普通自動車免許'],
  required_experience_years: 3,
  status: 'under_review',
  rejection_reason: null,
  attachments: [],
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
}

function createRequest(url: string, options?: RequestInit) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new NextRequest(new URL(url, 'http://localhost:3000'), options as any)
}

// ============================================================
// GET /api/admin/projects (list)
// ============================================================

describe('GET /api/admin/projects (list)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects')
    const res = await GET(req)
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
  })

  it('returns under_review projects by default', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. list query (direct await)
    queueResponse({
      data: [{ ...mockProjectRow, companies: { name: 'テスト建設' } }],
      error: null,
    })
    queueProjectCounts({ underReview: 1, published: 2, rejected: 0, total: 3 })

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.projects).toHaveLength(1)
    expect(body.projects[0].title).toBe('テスト案件')
    expect(body.projects[0].companyName).toBe('テスト建設')
    expect(body.counts.underReview).toBe(1)
    expect(body.counts.published).toBe(2)
    expect(body.nextCursor).toBeNull()
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'under_review')
    expect(mockSupabaseChain.order).toHaveBeenCalledWith('updated_at', { ascending: true })
  })

  it('returns published projects when status=published', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [{ ...mockProjectRow, status: 'published', companies: { name: 'テスト建設' } }],
      error: null,
    })
    queueProjectCounts({ underReview: 0, published: 1, rejected: 0, total: 1 })

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects?status=published')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'published')
  })

  it('returns all projects when status=all', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [{ ...mockProjectRow, companies: { name: 'テスト建設' } }],
      error: null,
    })
    queueProjectCounts({ underReview: 1, published: 0, rejected: 0, total: 1 })

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects?status=all')
    const res = await GET(req)
    expect(res.status).toBe(200)
  })

  it('rejects invalid status values', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects?status=invalid_value')
    const res = await GET(req)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('status must be one of: under_review, published, rejected, all')
  })

  it('rejects invalid limit values', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects?limit=0')
    const res = await GET(req)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('limit must be at least 1')
  })

  it('applies query search filter', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects?query=渋谷')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalled()
  })

  it('rejects malformed cursor input', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects?cursor=bad-cursor')
    const res = await GET(req)

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('cursor must be a valid pagination cursor')
  })

  it('combines search and cursor filters into a single or clause', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueProjectCounts({ underReview: 0, published: 0, rejected: 0, total: 0 })

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest(
      '/api/admin/projects?query=渋谷&cursor=2026-03-13T00:00:00Z|prj_TEST000000000000000001',
    )
    const res = await GET(req)

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalledTimes(1)
    expect(mockSupabaseChain.or).toHaveBeenCalledWith(
      'and(or(title.ilike.%22*渋谷*%22,companies.name.ilike.%22*渋谷*%22),or(updated_at.gt.2026-03-13T00:00:00Z,and(updated_at.eq.2026-03-13T00:00:00Z,id.gt.prj_TEST000000000000000001)))',
    )
  })

  it('accepts offset-form cursor input', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueProjectCounts({ underReview: 0, published: 0, rejected: 0, total: 0 })

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest(
      '/api/admin/projects?status=published&cursor=2026-03-13T00:00:00.123%2B00:00%7Cprj_TEST000000000000000001',
    )
    const res = await GET(req)

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalledWith(
      'created_at.lt.2026-03-13T00:00:00.123+00:00,and(created_at.eq.2026-03-13T00:00:00.123+00:00,id.lt.prj_TEST000000000000000001)',
    )
  })

  it('returns counts for all statuses', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })
    queueProjectCounts({ underReview: 3, published: 5, rejected: 1, total: 11 })

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects')
    const res = await GET(req)
    const body = await res.json()
    expect(body.counts.underReview).toBe(3)
    expect(body.counts.published).toBe(5)
    expect(body.counts.rejected).toBe(1)
    expect(body.counts.total).toBe(11)
  })

  it('returns nextCursor when more items exist', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // Return limit+1 items to indicate more pages
    const items = Array.from({ length: 21 }, (_, i) => ({
      ...mockProjectRow,
      id: `prj_TEST00000000000000000${String(i + 1).padStart(2, '0')}`,
      created_at: `2026-03-${String(i + 1).padStart(2, '0')}T00:00:00Z`,
      companies: { name: 'テスト建設' },
    }))
    queueResponse({ data: items, error: null })
    queueProjectCounts({ underReview: 21, published: 0, rejected: 0, total: 21 })

    const { GET } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects?limit=20')
    const res = await GET(req)
    const body = await res.json()
    expect(body.projects).toHaveLength(20) // Trimmed to limit
    expect(body.nextCursor).toBe('2026-03-13T00:00:00.000Z|prj_TEST0000000000000000020')
  })
})

describe('admin project proxy create routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('creates a published project for a target company', async () => {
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
      data: {
        ...mockProjectRow,
        attachments: [],
        status: 'published',
        company_id: mockCompanyRow.id,
        created_by_user_id: 'usr_TARGET0000000000000001',
      },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/route')
    const req = createRequest('/api/admin/projects', {
      method: 'POST',
      body: JSON.stringify({
        companyId: mockCompanyRow.id,
        status: 'published',
        title: mockProjectRow.title,
        description: mockProjectRow.description,
        requiredJobCategories: mockProjectRow.required_job_categories,
        requiredHeadcount: mockProjectRow.required_headcount,
        location: mockProjectRow.location,
        startDate: mockProjectRow.start_date,
        endDate: mockProjectRow.end_date,
        compensation: mockProjectRow.compensation,
        requiredQualifications: mockProjectRow.required_qualifications,
        requiredExperienceYears: mockProjectRow.required_experience_years,
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(201)
    expect(mockSupabaseChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        company_id: mockCompanyRow.id,
        created_by_user_id: 'usr_TARGET0000000000000001',
        status: 'published',
      }),
    )
  })

  it('promotes a draft project to published via admin patch route', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockProjectRow, attachments: [], status: 'draft' },
      error: null,
    })
    queueResponse({
      data: { status: 'active' },
      error: null,
    })
    queueResponse({
      data: { ...mockProjectRow, attachments: [], status: 'published' },
      error: null,
    })

    const { PATCH } = await import('@/app/api/admin/projects/[id]/route')
    const req = createRequest(`/api/admin/projects/${mockProjectRow.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'published' }),
    })
    const res = await PATCH(req, {
      params: Promise.resolve({ id: mockProjectRow.id }),
    })

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'published' }),
    )
  })
})

// ============================================================
// GET /api/admin/projects/[id] (detail)
// ============================================================

describe('GET /api/admin/projects/[id] (detail)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { GET } = await import('@/app/api/admin/projects/[id]/route')
    const req = createRequest('/api/admin/projects/prj_TEST000000000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 for invalid prefixed ID', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { GET } = await import('@/app/api/admin/projects/[id]/route')
    const req = createRequest('/api/admin/projects/invalid-id')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'invalid-id' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 404 when project not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { GET } = await import('@/app/api/admin/projects/[id]/route')
    const req = createRequest('/api/admin/projects/prj_NOTEXIST0000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'prj_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns full project detail with company info', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch project (.single())
    queueResponse({ data: mockProjectRow, error: null })
    // 2. Fetch company (.single())
    queueResponse({ data: mockCompanyRow, error: null })

    const { GET } = await import('@/app/api/admin/projects/[id]/route')
    const req = createRequest('/api/admin/projects/prj_TEST000000000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.project.id).toBe('prj_TEST000000000000000001')
    expect(body.project.title).toBe('テスト案件')
    expect(body.project.companyId).toBe('cmp_TEST000000000000000001')
    expect(body.project.company.name).toBe('テスト建設')
    expect(body.project.company.address).toBe('東京都渋谷区')
    expect(body.project.requiredJobCategories).toEqual(['大工', '鳶'])
  })

  it('returns all statuses (admin can view any status)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockProjectRow, status: 'rejected', rejection_reason: '不備あり' },
      error: null,
    })
    queueResponse({ data: mockCompanyRow, error: null })

    const { GET } = await import('@/app/api/admin/projects/[id]/route')
    const req = createRequest('/api/admin/projects/prj_TEST000000000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.project.status).toBe('rejected')
    expect(body.project.rejectionReason).toBe('不備あり')
  })

  it('includes normalized attachments in project detail', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: {
        ...mockProjectRow,
        attachments: [
          {
            kind: 'image',
            path: 'prj_TEST000000000000000001/attachments/att_image_photo.jpg',
            fileName: 'photo.jpg',
            contentType: 'image/jpeg',
            size: 12345,
            publicUrl: 'https://example.com/photo.jpg',
          },
          {
            kind: 'document',
            path: 'prj_TEST000000000000000001/attachments/att_doc_spec.pdf',
            fileName: 'spec.pdf',
            contentType: 'application/pdf',
            size: 45678,
            publicUrl: 'https://example.com/spec.pdf',
          },
        ],
      },
      error: null,
    })
    queueResponse({ data: mockCompanyRow, error: null })

    const { GET } = await import('@/app/api/admin/projects/[id]/route')
    const req = createRequest('/api/admin/projects/prj_TEST000000000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.project.attachments).toEqual([
      expect.objectContaining({
        kind: 'image',
        fileName: 'photo.jpg',
        publicUrl: 'https://example.com/photo.jpg',
      }),
      expect.objectContaining({
        kind: 'document',
        fileName: 'spec.pdf',
        publicUrl: 'https://example.com/spec.pdf',
      }),
    ])
  })
})

// ============================================================
// PATCH /api/admin/projects/[id]/content
// ============================================================

describe('PATCH /api/admin/projects/[id]/content', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { PATCH } = await import('@/app/api/admin/projects/[id]/content/route')
    const req = createRequest(`/api/admin/projects/${mockProjectRow.id}/content`, {
      method: 'PATCH',
      body: JSON.stringify({ title: '更新' }),
    })
    const res = await PATCH(req, { params: Promise.resolve({ id: mockProjectRow.id }) })
    expect(res.status).toBe(401)
  })

  it('updates a closed project in place (no company workflow)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const closed = { ...mockProjectRow, status: 'closed' as const, title: '古い' }
    queueResponse({ data: closed, error: null })
    queueResponse({
      data: { ...closed, title: '新タイトル', updated_at: '2026-04-20T00:00:00Z' },
      error: null,
    })
    const { PATCH } = await import('@/app/api/admin/projects/[id]/content/route')
    const req = createRequest(`/api/admin/projects/${closed.id}/content`, {
      method: 'PATCH',
      body: JSON.stringify({ title: '新タイトル' }),
    })
    const res = await PATCH(req, { params: Promise.resolve({ id: closed.id }) })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.project.title).toBe('新タイトル')
    expect(body.project.status).toBe('closed')
  })

  it('rejects listingPaused when not published', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const closed = { ...mockProjectRow, status: 'closed' as const }
    queueResponse({ data: closed, error: null })
    const { PATCH } = await import('@/app/api/admin/projects/[id]/content/route')
    const req = createRequest(`/api/admin/projects/${closed.id}/content`, {
      method: 'PATCH',
      body: JSON.stringify({ listingPaused: true }),
    })
    const res = await PATCH(req, { params: Promise.resolve({ id: closed.id }) })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain('listingPaused')
  })
})

// ============================================================
// POST /api/admin/projects/[id]/approve
// ============================================================

describe('POST /api/admin/projects/[id]/approve', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import('@/app/api/admin/projects/[id]/approve/route')
    const req = createRequest('/api/admin/projects/prj_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 for invalid prefixed ID', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/projects/[id]/approve/route')
    const req = createRequest('/api/admin/projects/invalid/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'invalid' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 404 when project not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { POST } = await import('@/app/api/admin/projects/[id]/approve/route')
    const req = createRequest('/api/admin/projects/prj_NOTEXIST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when project is published', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockProjectRow, status: 'published' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/[id]/approve/route')
    const req = createRequest('/api/admin/projects/prj_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Project is not in under_review status')
  })

  it('returns 400 when project is rejected', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockProjectRow, status: 'rejected' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/[id]/approve/route')
    const req = createRequest('/api/admin/projects/prj_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('returns 400 when project is draft', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockProjectRow, status: 'draft' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/[id]/approve/route')
    const req = createRequest('/api/admin/projects/prj_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('returns 400 when project is closed', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockProjectRow, status: 'closed' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/[id]/approve/route')
    const req = createRequest('/api/admin/projects/prj_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('approves under_review project and sends notifications', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch project (.single())
    queueResponse({ data: mockProjectRow, error: null })
    // 2. Update project (.single())
    queueResponse({
      data: { ...mockProjectRow, status: 'published' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/[id]/approve/route')
    const req = createRequest('/api/admin/projects/prj_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.project.status).toBe('published')

    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'cmp_TEST000000000000000001',
        type: 'project_approved',
      })
    )
  })

  it('returns 409 on optimistic lock conflict', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch project (.single()) — status is under_review
    queueResponse({ data: mockProjectRow, error: null })
    // 2. Update returns null (someone else changed status)
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/admin/projects/[id]/approve/route')
    const req = createRequest('/api/admin/projects/prj_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toContain('ステータスが変更されています')
  })
})

// ============================================================
// POST /api/admin/projects/[id]/reject
// ============================================================

describe('POST /api/admin/projects/[id]/reject', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'test' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 for invalid prefixed ID', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/invalid/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'test' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'invalid' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when reason is missing', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason is required')
  })

  it('returns 400 when reason is empty string', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('returns 400 when reason is whitespace only', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '   ' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason is required')
  })

  it('returns 400 when reason exceeds 1000 characters (multibyte)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    // 1001 multibyte characters
    const longReason = 'あ'.repeat(1001)
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: longReason }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason must be 1000 characters or less')
  })

  it('accepts exactly 1000 multibyte characters', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch project (.single())
    queueResponse({ data: mockProjectRow, error: null })
    // 2. Update project (.single())
    queueResponse({
      data: { ...mockProjectRow, status: 'rejected', rejection_reason: 'あ'.repeat(1000) },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'あ'.repeat(1000) }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.project.status).toBe('rejected')
  })

  it('returns 404 when project not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_NOTEXIST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '不備あり' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when project is published', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockProjectRow, status: 'published' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '不備あり' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('returns 400 when project is draft', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockProjectRow, status: 'draft' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '不備あり' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('rejects under_review project with reason and sends notifications', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch project (.single())
    queueResponse({ data: mockProjectRow, error: null })
    // 2. Update project (.single())
    queueResponse({
      data: { ...mockProjectRow, status: 'rejected', rejection_reason: '書類不備のため差し戻し' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '書類不備のため差し戻し' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.project.status).toBe('rejected')
    expect(body.project.rejectionReason).toBe('書類不備のため差し戻し')

    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'cmp_TEST000000000000000001',
        type: 'project_rejected',
      })
    )
  })

  it('returns 409 on optimistic lock conflict', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: mockProjectRow, error: null })
    queueResponse({ data: null, error: null })

    const { POST } = await import('@/app/api/admin/projects/[id]/reject/route')
    const req = createRequest('/api/admin/projects/prj_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '不備あり' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
    })
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toContain('ステータスが変更されています')
  })
})
