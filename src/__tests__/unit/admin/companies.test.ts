// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// --- Mocks ---

const mockGetCurrentAdmin = vi.fn()
vi.mock('@/lib/auth/admin-session', () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
}))

// Queue-based Supabase mock: each query resolution pops from the queue
let resolveQueue: Array<{ data: unknown; error: unknown }> = []
let resolveIndex = 0

function queueResponse(resp: { data: unknown; error: unknown }) {
  resolveQueue.push(resp)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = [
  'from',
  'select',
  'eq',
  'neq',
  'ilike',
  'or',
  'order',
  'update',
  'insert',
  'limit',
]
chainMethods.forEach((method) => {
  mockSupabaseChain[method] = vi.fn(() => mockSupabaseChain)
})

// .single() returns a Promise from the queue
mockSupabaseChain.single = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

mockSupabaseChain.rpc = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

// Direct await (no .single()) also pops from the queue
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

const mockCompanyRow = {
  id: 'cmp_TEST000000000000000001',
  name: 'テスト建設',
  address: '東京都渋谷区',
  contact_info: '03-1234-5678',
  construction_license_number: '東京都知事許可第12345号',
  strengths: '木造建築',
  specialties: 'リフォーム',
  logo_url: null,
  photo_urls: [],
  status: 'provisional',
  receiving_interest: 'if_timing',
  receiving_interest_set_at: '2026-03-13T00:00:00Z',
  identity_verification_status: 'none',
  stripe_identity_session_id: null,
  anti_social_check_status: 'none',
  anti_social_check_expires_at: null,
  referral_code: 'ABCD1234',
  referral_count: 0,
  referral_badge: null,
  average_rating: 0,
  rejection_reason: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

function createRequest(url: string, options?: RequestInit) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new NextRequest(new URL(url, 'http://localhost:3000'), options as any)
}

// --- Tests ---

describe('GET /api/admin/companies (list)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { GET } = await import('@/app/api/admin/companies/route')
    const req = createRequest('/api/admin/companies')
    const res = await GET(req)
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
  })

  it('returns companies filtered by status (default: provisional)', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // The list query uses .order() which is awaited directly (no .single())
    queueResponse({ data: [mockCompanyRow], error: null })

    const { GET } = await import('@/app/api/admin/companies/route')
    const req = createRequest('/api/admin/companies')
    const res = await GET(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.companies).toHaveLength(1)
    expect(body.companies[0].name).toBe('テスト建設')
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'provisional')
  })

  it('filters by specified status', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/companies/route')
    const req = createRequest('/api/admin/companies?status=active')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'active')
  })

  it('filters by search keyword', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/companies/route')
    const req = createRequest('/api/admin/companies?search=テスト')
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(mockSupabaseChain.ilike).toHaveBeenCalledWith('name', '%テスト%')
  })

  it('rejects malformed cursor input', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { GET } = await import('@/app/api/admin/companies/route')
    const req = createRequest('/api/admin/companies?cursor=bad-cursor')
    const res = await GET(req)

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('cursor must be a valid pagination cursor')
  })

  it('accepts offset-form cursor input', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/companies/route')
    const req = createRequest(
      '/api/admin/companies?status=active&cursor=2026-03-13T00:00:00.123%2B00:00%7Ccmp_TEST000000000000000001',
    )
    const res = await GET(req)

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalledWith(
      'created_at.lt.2026-03-13T00:00:00.123+00:00,and(created_at.eq.2026-03-13T00:00:00.123+00:00,id.lt.cmp_TEST000000000000000001)',
    )
  })

  it('rejects invalid limit values', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)

    const { GET } = await import('@/app/api/admin/companies/route')
    const req = createRequest('/api/admin/companies?limit=0')
    const res = await GET(req)

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('limit must be at least 1')
  })

  it('returns nextCursor when more items exist', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const items = Array.from({ length: 21 }, (_, index) => ({
      ...mockCompanyRow,
      id: `cmp_TEST0000000000000000${String(index).padStart(2, '0')}`,
      name: `テスト建設 ${index + 1}`,
      created_at: `2026-03-${String((index % 9) + 1).padStart(2, '0')}T00:00:00Z`,
    }))
    queueResponse({ data: items, error: null })

    const { GET } = await import('@/app/api/admin/companies/route')
    const req = createRequest('/api/admin/companies?status=active&limit=20')
    const res = await GET(req)

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.companies).toHaveLength(20)
    expect(body.nextCursor).toBe('2026-03-02T00:00:00.000Z|cmp_TEST000000000000000019')
    expect(mockSupabaseChain.limit).toHaveBeenCalledWith(21)
  })

  it('returns camelCase response fields', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [mockCompanyRow], error: null })

    const { GET } = await import('@/app/api/admin/companies/route')
    const req = createRequest('/api/admin/companies')
    const res = await GET(req)
    const body = await res.json()
    const company = body.companies[0]
    expect(company.contactInfo).toBe('03-1234-5678')
    expect(company.rejectionReason).toBeNull()
    expect(company.createdAt).toBe('2026-03-13T00:00:00Z')
  })
})

describe('GET /api/admin/companies/search', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { GET } = await import('@/app/api/admin/companies/search/route')
    const req = createRequest('/api/admin/companies/search?query=テスト')
    const res = await GET(req)
    expect(res.status).toBe(401)
  })

  it('returns matching active companies excluding the source company', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [
        {
          id: 'cmp_TARGET0000000000000001',
          name: '統合先建設',
          address: '東京都港区',
          status: 'active',
        },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/admin/companies/search/route')
    const req = createRequest(
      '/api/admin/companies/search?query=統合&excludeCompanyId=cmp_TEST000000000000000001',
    )
    const res = await GET(req)

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.companies).toEqual([
      {
        id: 'cmp_TARGET0000000000000001',
        name: '統合先建設',
        address: '東京都港区',
        status: 'active',
      },
    ])
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'active')
    expect(mockSupabaseChain.neq).toHaveBeenCalledWith(
      'id',
      'cmp_TEST000000000000000001',
    )
    expect(mockSupabaseChain.or).toHaveBeenCalledWith(
      'name.ilike.%22*統合*%22,address.ilike.%22*統合*%22',
    )
  })

  it('filters search results to companies with members when requireCompanyUser=true', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [
        {
          id: 'cmp_TARGET0000000000000001',
          name: '統合先建設',
          address: '東京都港区',
          status: 'active',
          users: [{ id: 'usr_TARGET0000000000000001' }],
        },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/admin/companies/search/route')
    const req = createRequest('/api/admin/companies/search?query=統合&requireCompanyUser=true')
    const res = await GET(req)

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.companies).toEqual([
      {
        id: 'cmp_TARGET0000000000000001',
        name: '統合先建設',
        address: '東京都港区',
        status: 'active',
      },
    ])
    expect(mockSupabaseChain.select).toHaveBeenCalledWith(
      'id, name, address, status, users!inner(id)',
    )
  })

  it('escapes reserved PostgREST characters in search queries', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: [], error: null })

    const { GET } = await import('@/app/api/admin/companies/search/route')
    const req = createRequest('/api/admin/companies/search?query=100%25_%22%E7%B5%B1%E5%90%88%22')
    const res = await GET(req)

    expect(res.status).toBe(200)
    expect(mockSupabaseChain.or).toHaveBeenCalledWith(
      'name.ilike.%22*100\\%\\_\\\"統合\\\"*%22,address.ilike.%22*100\\%\\_\\\"統合\\\"*%22',
    )
  })
})

describe('GET /api/admin/companies/[id] (detail)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { GET } = await import('@/app/api/admin/companies/[id]/route')
    const req = createRequest('/api/admin/companies/cmp_TEST000000000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 when company not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // .single() returns not found
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { GET } = await import('@/app/api/admin/companies/[id]/route')
    const req = createRequest('/api/admin/companies/cmp_NOTEXIST0000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'cmp_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBe('Company not found')
  })

  it('returns full company detail with camelCase fields', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: mockCompanyRow, error: null })

    const { GET } = await import('@/app/api/admin/companies/[id]/route')
    const req = createRequest('/api/admin/companies/cmp_TEST000000000000000001')
    const res = await GET(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.company.id).toBe('cmp_TEST000000000000000001')
    expect(body.company.name).toBe('テスト建設')
    expect(body.company.contactInfo).toBe('電話: 03-1234-5678')
    expect(body.company.constructionLicenseNumber).toBe('東京都知事許可第12345号')
    expect(body.company.status).toBe('provisional')
  })
})

describe('POST /api/admin/companies/[id]/approve', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import(
      '@/app/api/admin/companies/[id]/approve/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 when company not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // Fetch company via .single()
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/approve/route'
    )
    const req = createRequest('/api/admin/companies/cmp_NOTEXIST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when company is not provisional', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockCompanyRow, status: 'active' },
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/approve/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Company is not in provisional status')
  })

  it('returns 400 when suspended company tries to approve', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockCompanyRow, status: 'suspended' },
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/approve/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
  })

  it('approves provisional company and sends notifications', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch company (.single())
    queueResponse({ data: mockCompanyRow, error: null })
    // 2. Update company (.single())
    queueResponse({
      data: { ...mockCompanyRow, status: 'active', rejection_reason: null },
      error: null,
    })
    // 3. Fetch users (direct await, no .single())
    queueResponse({
      data: [{ id: 'usr_TEST000000000000000001' }],
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/approve/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/approve', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.company.status).toBe('active')
    expect(body.company.name).toBe('テスト建設')

    // Verify in-app notifications sent
    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'cmp_TEST000000000000000001',
        type: 'company_approved',
      })
    )

    // Verify LINE notifications sent
    expect(mockSendLineNotification).toHaveBeenCalledWith(
      'usr_TEST000000000000000001',
      'company_approved',
      {}
    )
  })
})

describe('POST /api/admin/companies/[id]/reject', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import(
      '@/app/api/admin/companies/[id]/reject/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'test' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 400 when reason is missing', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import(
      '@/app/api/admin/companies/[id]/reject/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason is required')
  })

  it('returns 400 when reason is whitespace only', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import(
      '@/app/api/admin/companies/[id]/reject/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '   ' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason is required')
  })

  it('returns 400 when reason exceeds 1000 characters', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import(
      '@/app/api/admin/companies/[id]/reject/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'a'.repeat(1001) }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Reason must be 1000 characters or less')
  })

  it('returns 404 when company not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // Fetch company via .single()
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/reject/route'
    )
    const req = createRequest('/api/admin/companies/cmp_NOTEXIST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '書類不備' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when company is not provisional', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockCompanyRow, status: 'active' },
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/reject/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '書類不備' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Company is not in provisional status')
  })

  it('rejects provisional company with reason and sends notifications', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch company (.single())
    queueResponse({ data: mockCompanyRow, error: null })
    // 2. Update company (.single())
    queueResponse({
      data: { ...mockCompanyRow, rejection_reason: '書類不備のため差し戻し' },
      error: null,
    })
    // 3. Fetch users (direct await)
    queueResponse({
      data: [{ id: 'usr_TEST000000000000000001' }],
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/reject/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: '書類不備のため差し戻し' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.company.status).toBe('provisional')
    expect(body.company.rejectionReason).toBe('書類不備のため差し戻し')

    // Verify in-app notifications
    expect(mockCreateNotificationsForCompany).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'cmp_TEST000000000000000001',
        type: 'company_rejected',
      })
    )

    // Verify LINE notifications
    expect(mockSendLineNotification).toHaveBeenCalledWith(
      'usr_TEST000000000000000001',
      'company_rejected',
      { reason: '書類不備のため差し戻し' }
    )
  })
})

describe('POST /api/admin/companies/[id]/merge', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import('@/app/api/admin/companies/[id]/merge/route')
    const req = createRequest('/api/admin/companies/cmp_TEST/merge', {
      method: 'POST',
      body: JSON.stringify({
        targetCompanyId: 'cmp_TARGET0000000000000001',
        reason: '重複登録のため',
        confirmationText: 'MERGE',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 400 when confirmation text is invalid', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/companies/[id]/merge/route')
    const req = createRequest('/api/admin/companies/cmp_TEST/merge', {
      method: 'POST',
      body: JSON.stringify({
        targetCompanyId: 'cmp_TARGET0000000000000001',
        reason: '重複登録のため',
        confirmationText: 'NOPE',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('confirmationText must be MERGE')
  })

  it('rejects source and target being the same', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    const { POST } = await import('@/app/api/admin/companies/[id]/merge/route')
    const req = createRequest('/api/admin/companies/cmp_TEST/merge', {
      method: 'POST',
      body: JSON.stringify({
        targetCompanyId: 'cmp_TEST000000000000000001',
        reason: '重複登録のため',
        confirmationText: 'MERGE',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Source and target companies must differ')
  })

  it('maps pending revision conflicts to 409', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: null,
      error: { message: 'company_merge_pending_revision' },
    })

    const { POST } = await import('@/app/api/admin/companies/[id]/merge/route')
    const req = createRequest('/api/admin/companies/cmp_TEST/merge', {
      method: 'POST',
      body: JSON.stringify({
        targetCompanyId: 'cmp_TARGET0000000000000001',
        reason: '重複登録のため',
        confirmationText: 'MERGE',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toBe('Pending company profile revision blocks merge')
  })

  it('calls merge_companies rpc and returns audit metadata on success', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: [
        {
          audit_id: 'cma_TEST0000000000000001',
          source_company_id: 'cmp_TEST000000000000000001',
          target_company_id: 'cmp_TARGET0000000000000001',
          target_company_name: '統合先建設',
        },
      ],
      error: null,
    })

    const { POST } = await import('@/app/api/admin/companies/[id]/merge/route')
    const req = createRequest('/api/admin/companies/cmp_TEST/merge', {
      method: 'POST',
      body: JSON.stringify({
        targetCompanyId: 'cmp_TARGET0000000000000001',
        reason: '重複登録のため',
        confirmationText: 'MERGE',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.merge.auditId).toBe('cma_TEST0000000000000001')
    expect(body.merge.targetCompanyId).toBe('cmp_TARGET0000000000000001')
    expect(body.merge.targetCompanyName).toBe('統合先建設')
    expect(mockSupabaseChain.rpc).toHaveBeenCalledWith('merge_companies', {
      p_source_company_id: 'cmp_TEST000000000000000001',
      p_target_company_id: 'cmp_TARGET0000000000000001',
      p_actor_admin_id: 'adm_SEED000000000000000001',
      p_reason: '重複登録のため',
    })
  })
})

describe('POST /api/admin/companies/[id]/suspend', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue = []
    resolveIndex = 0
  })

  it('returns 401 when not authenticated', async () => {
    mockGetCurrentAdmin.mockResolvedValue(null)
    const { POST } = await import(
      '@/app/api/admin/companies/[id]/suspend/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/suspend', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(401)
  })

  it('returns 404 when company not found', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({ data: null, error: { message: 'no rows' } })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/suspend/route'
    )
    const req = createRequest('/api/admin/companies/cmp_NOTEXIST/suspend', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_NOTEXIST0000000000001' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 400 when company is already suspended', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    queueResponse({
      data: { ...mockCompanyRow, status: 'suspended' },
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/suspend/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/suspend', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Company is already suspended')
  })

  it('suspends provisional company', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch company (.single())
    queueResponse({ data: mockCompanyRow, error: null })
    // 2. Update company (.single())
    queueResponse({
      data: { ...mockCompanyRow, status: 'suspended' },
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/suspend/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/suspend', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.company.status).toBe('suspended')
  })

  it('suspends active company', async () => {
    mockGetCurrentAdmin.mockResolvedValue(ADMIN_PAYLOAD)
    // 1. Fetch company (.single())
    queueResponse({
      data: { ...mockCompanyRow, status: 'active' },
      error: null,
    })
    // 2. Update company (.single())
    queueResponse({
      data: { ...mockCompanyRow, status: 'suspended' },
      error: null,
    })

    const { POST } = await import(
      '@/app/api/admin/companies/[id]/suspend/route'
    )
    const req = createRequest('/api/admin/companies/cmp_TEST/suspend', {
      method: 'POST',
    })
    const res = await POST(req, {
      params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.company.status).toBe('suspended')
  })
})
