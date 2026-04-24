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

const mockCreateNotificationsForCompany = vi.fn().mockResolvedValue(undefined)
vi.mock('@/lib/notifications/service', () => ({
  createNotificationsForCompany: (...args: unknown[]) =>
    mockCreateNotificationsForCompany(...args),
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
  company_id: 'cmp_TEST000000000000000001',
  reference_number: 'JP-000001',
  title: 'テスト求人',
  description: '仕事内容の説明',
  state: '東京都',
  city: '渋谷区',
  station: null,
  salary: '月給300,000円',
  job_type: 'full_time',
  benefits: '社会保険完備',
  insurance: '雇用保険、労災保険',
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
  status: 'under_review',
  rejection_reason: null,
  published_at: null,
  expires_at: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

function createRequest(url: string, options?: RequestInit) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new NextRequest(new URL(url, 'http://localhost:3000'), options as any)
}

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

  it('returns 404 when job posting not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/approve/route')
    const req = createRequest('/api/admin/job-postings/jpst_NOTEXIST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_NOTEXIST0000000000001' }),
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
    const body = await res.json()
    expect(body.error).toBe('Job posting is not in under_review status')
  })

  it('returns 400 when job posting is rejected', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'rejected' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/approve/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('returns 400 when job posting is draft', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'draft' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/approve/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('returns 400 when job posting is closed', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'closed' },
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
      data: { ...mockJobPostingRow, status: 'published', published_at: '2026-03-14T00:00:00Z' },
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

  it('preserves existing published_at when approving a resubmitted job posting', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const alreadyPublished = {
      ...mockJobPostingRow,
      published_at: '2026-03-20T00:00:00Z',
    }
    queueResponse({ data: alreadyPublished, error: null })
    queueResponse({
      data: { ...alreadyPublished, status: 'published' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/approve/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/approve', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.update).toHaveBeenCalledWith(
      expect.objectContaining({
        published_at: '2026-03-20T00:00:00Z',
      }),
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
    const body = await res.json()
    expect(body.error).toContain('ステータスが変更されています')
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

  it('returns 400 when reason is empty string', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('returns 400 when reason is whitespace only', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '   ' }),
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

  it('accepts exactly 1000 multibyte characters', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: mockJobPostingRow, error: null })
    queueResponse({
      data: { ...mockJobPostingRow, status: 'rejected', rejection_reason: 'あ'.repeat(1000) },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'あ'.repeat(1000) }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.jobPosting.status).toBe('rejected')
  })

  it('returns 404 for invalid prefixed ID', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/invalid/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'test' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'invalid' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 404 when job posting not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/jpst_NOTEXIST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '不備あり' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when job posting is published', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'published' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/reject/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '不備あり' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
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
    const body = await res.json()
    expect(body.error).toContain('ステータスが変更されています')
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

  it('returns 400 when job posting is under_review', async () => {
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

  it('returns 400 when job posting is rejected', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'rejected' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/close/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/close', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('returns 400 when job posting is draft', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'draft' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/close/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/close', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('returns 400 when job posting is already closed', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockJobPostingRow, status: 'closed' },
      error: null,
    })

    const { POST } = await import('@/app/api/admin/job-postings/[id]/close/route')
    const req = createRequest('/api/admin/job-postings/jpst_TEST/close', { method: 'POST' })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('closes published job posting', async () => {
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

    // No notifications for close
    expect(mockCreateNotificationsForCompany).not.toHaveBeenCalled()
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
    const body = await res.json()
    expect(body.error).toContain('ステータスが変更されています')
  })
})
