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
const chainMethods = ['from', 'select', 'eq', 'neq', 'ilike', 'order', 'update', 'insert']
chainMethods.forEach((method) => {
  mockSupabaseChain[method] = vi.fn(() => mockSupabaseChain)
})

mockSupabaseChain.single = vi.fn(() => {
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

const mockCheckRow = {
  id: 'asc_TEST000000000000000001',
  company_id: 'cmp_TEST000000000000000001',
  stripe_checkout_session_id: 'cs_test_123',
  stripe_payment_intent_id: 'pi_test_123',
  amount: 10000,
  status: 'paid',
  reviewed_by_admin_id: null,
  reviewed_at: null,
  rejection_reason: null,
  expires_at: null,
  created_at: '2026-03-14T00:00:00Z',
  updated_at: '2026-03-14T00:00:00Z',
}

const mockCheckWithCompany = {
  ...mockCheckRow,
  companies: { name: 'テスト建設' },
}

function createRequest(url: string, options?: RequestInit) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new NextRequest(new URL(url, 'http://localhost:3000'), options as any)
}

// --- Tests ---

describe('GET /api/admin/antisocial-checks (list)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { GET } = await import('@/app/api/admin/antisocial-checks/route')
    const req = createRequest('/api/admin/antisocial-checks')
    const res = await GET(req)
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
  })

  it('returns checks filtered by default status (paid)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [mockCheckWithCompany], error: null })

    const { GET } = await import('@/app/api/admin/antisocial-checks/route')
    const req = createRequest('/api/admin/antisocial-checks')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.checks).toHaveLength(1)
    expect(body.checks[0].companyName).toBe('テスト建設')
    expect(body.checks[0].status).toBe('paid')
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'paid')
  })

  it('filters by specified status', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/antisocial-checks/route')
    const req = createRequest('/api/admin/antisocial-checks?status=approved')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'approved')
  })

  it('returns 400 for invalid status', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { GET } = await import('@/app/api/admin/antisocial-checks/route')
    const req = createRequest('/api/admin/antisocial-checks?status=invalid')
    const res = await GET(req)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Invalid status parameter')
  })

  it('filters by search keyword (company name)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/antisocial-checks/route')
    const req = createRequest('/api/admin/antisocial-checks?search=テスト')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.ilike).toHaveBeenCalledWith('companies.name', '%テスト%')
  })
})

describe('POST /api/admin/antisocial-checks/[id]/approve', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/approve/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 when check not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/approve/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_NOTEXIST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when check is not in paid status (approved)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockCheckRow, status: 'approved' },
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/approve/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('この申請は既に処理されています')
  })

  it('returns 400 when check is not in paid status (rejected)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockCheckRow, status: 'rejected' },
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/approve/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('approves paid check, updates company, and sends notifications', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
    // 1. Fetch check (.single())
    queueResponse({ data: mockCheckRow, error: null })
    // 2. Update anti_social_checks (.single())
    queueResponse({
      data: {
        ...mockCheckRow,
        status: 'approved',
        reviewed_by_admin_id: ADMIN_PAYLOAD.admin_id,
        reviewed_at: new Date().toISOString(),
        expires_at: expiresAt,
      },
      error: null,
    })
    // 3. Update companies (.single())
    queueResponse({ data: {}, error: null })
    // 4. Fetch users (direct await)
    queueResponse({
      data: [{ id: 'usr_TEST000000000000000001' }],
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/approve/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.check.status).toBe('approved')
    expect(body.check.expiresAt).toBeTruthy()

    // Verify in-app notifications
    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'cmp_TEST000000000000000001',
        type: 'company_approved',
        title: '反社チェック認証完了',
      })
    )

    // Verify LINE notifications
    expect(mockSendLineNotification).toHaveBeenCalledWith(
      'usr_TEST000000000000000001',
      'company_approved',
      expect.any(Object)
    )
  })

  it('handles optimistic lock failure (concurrent approve)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch check (.single()) — paid status
    queueResponse({ data: mockCheckRow, error: null })
    // 2. Update fails — another admin already processed it
    queueResponse({ data: null, error: null })

    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/approve/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('この申請は既に処理されています')
  })
})

describe('POST /api/admin/antisocial-checks/[id]/reject', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/reject/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'test' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 400 when reason is missing', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/reject/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason is required')
  })

  it('returns 400 when reason is whitespace only', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/reject/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '   ' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason is required')
  })

  it('returns 400 when reason exceeds 1000 characters', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/reject/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'a'.repeat(1001) }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason must be 1000 characters or less')
  })

  it('returns 404 when check not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/reject/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_NOTEXIST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '確認書類不備' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when check is not in paid status', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockCheckRow, status: 'approved' },
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/reject/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '確認書類不備' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('rejects paid check with reason and sends notifications', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch check (.single())
    queueResponse({ data: mockCheckRow, error: null })
    // 2. Update anti_social_checks (.single())
    queueResponse({
      data: {
        ...mockCheckRow,
        status: 'rejected',
        reviewed_by_admin_id: ADMIN_PAYLOAD.admin_id,
        reviewed_at: new Date().toISOString(),
        rejection_reason: '確認書類不備',
      },
      error: null,
    })
    // 3. Update companies (.single())
    queueResponse({ data: {}, error: null })
    // 4. Fetch users (direct await)
    queueResponse({
      data: [{ id: 'usr_TEST000000000000000001' }],
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/antisocial-checks/[id]/reject/route'
    )
    const req = createRequest('/api/admin/antisocial-checks/asc_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '確認書類不備' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'asc_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.check.status).toBe('rejected')
    expect(body.check.rejectionReason).toBe('確認書類不備')

    // Verify in-app notifications
    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'cmp_TEST000000000000000001',
        type: 'company_rejected',
        title: '反社チェック不合格',
      })
    )

    // Verify LINE notifications
    expect(mockSendLineNotification).toHaveBeenCalledWith(
      'usr_TEST000000000000000001',
      'company_rejected',
      expect.objectContaining({ reason: '確認書類不備' })
    )
  })
})
