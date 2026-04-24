/**
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown }[] = []
  let resultIndex = 0

  const upload = vi.fn()
  const createSignedUrl = vi.fn()

  function nextResult() {
    const result = results[resultIndex] ?? { data: null, error: null }
    resultIndex += 1
    return result
  }

  const chainMethods = ['select', 'update', 'eq', 'order'] as const

  function buildChain(table: string): Record<string, unknown> {
    const chain: Record<string, unknown> = {}

    for (const method of chainMethods) {
      chain[method] = (...args: unknown[]) => {
        calls.push({ table, method, args })
        return chain
      }
    }

    chain.single = async () => nextResult()
    chain.then = (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
      Promise.resolve(nextResult()).then(resolve, reject)

    return chain
  }

  return {
    calls,
    upload,
    createSignedUrl,
    from: vi.fn((table: string) => buildChain(table)),
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      upload.mockReset()
      createSignedUrl.mockReset()
      this.from.mockClear()
    },
    setResults(nextResults: { data: unknown; error: unknown }[]) {
      results = nextResults
      resultIndex = 0
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
    storage: {
      from: () => ({
        upload: supabaseMock.upload,
        createSignedUrl: supabaseMock.createSignedUrl,
      }),
    },
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

const mockRenderPurchaseOrderPdf = vi.fn()
vi.mock('@/lib/pdf/purchase-order-template', () => ({
  renderPurchaseOrderPdf: (...args: unknown[]) => mockRenderPurchaseOrderPdf(...args),
}))

const orderingUser = {
  user_id: 'usr_TEST000000000000000001',
  company_id: 'cmp_TEST000000000000000001',
  auth_provider: 'line' as const,
  line_user_id: 'U_ordering',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
  iat: 0,
  exp: 0,
}

const outsiderUser = {
  ...orderingUser,
  user_id: 'usr_TEST000000000000000003',
  company_id: 'cmp_TEST000000000000000003',
}

const purchaseOrder = {
  id: 'po_TEST000000000000000001',
  order_number: 'PO-202603-00001',
  application_id: 'apl_TEST000000000000000001',
  project_id: 'prj_TEST000000000000000001',
  ordering_company_id: orderingUser.company_id,
  receiving_company_id: 'cmp_TEST000000000000000002',
  created_by_user_id: orderingUser.user_id,
  title: '受発注テスト案件',
  description: null,
  work_location: '東京都新宿区',
  work_period_start: '2026-03-18',
  work_period_end: '2026-03-31',
  payment_terms: '月末締め翌月末払い',
  payment_information: '振込先: テスト銀行',
  delivery_conditions: null,
  special_conditions: null,
  subtotal_amount: 500000,
  tax_amount: 50000,
  total_amount: 550000,
  status: 'draft',
  sent_at: null,
  approved_at: null,
  approved_by_user_id: null,
  rejection_reason: null,
  pdf_url: null,
  created_at: '2026-03-18T00:00:00Z',
  updated_at: '2026-03-18T00:00:00Z',
  ordering_company: {
    id: orderingUser.company_id,
    name: '発注会社株式会社',
    address: '東京都港区1-2-3',
    contact_info: '03-1111-1111',
  },
  receiving_company: {
    id: 'cmp_TEST000000000000000002',
    name: '受注建設株式会社',
    address: '東京都渋谷区4-5-6',
    contact_info: '03-2222-2222',
  },
  project: {
    id: 'prj_TEST000000000000000001',
    title: '都内改修工事',
    location: '東京都新宿区',
    start_date: '2026-03-18',
    end_date: '2026-03-31',
  },
}

const items = [
  {
    id: 'poi_TEST000000000000000001',
    purchase_order_id: purchaseOrder.id,
    description: '電気工事',
    quantity: 1,
    unit: '式',
    unit_price: 500000,
    tax_rate: 10,
    amount: 500000,
    sort_order: 0,
    created_at: '2026-03-18T00:00:00Z',
    updated_at: '2026-03-18T00:00:00Z',
  },
]

function request(url: string, method: 'GET' | 'POST') {
  return new NextRequest(url, { method })
}

beforeEach(() => {
  mockGetCurrentUser.mockReset()
  mockRenderPurchaseOrderPdf.mockReset()
  supabaseMock.reset()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('POST /api/purchase-orders/[id]/pdf', () => {
  it('generates, uploads, and persists the PDF path', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    mockRenderPurchaseOrderPdf.mockResolvedValue(new Uint8Array(Buffer.from('%PDF-test')))
    supabaseMock.upload.mockResolvedValue({ data: { path: 'ignored' }, error: null })
    supabaseMock.createSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://example.com/download.pdf' },
      error: null,
    })
    supabaseMock.setResults([
      { data: purchaseOrder, error: null },
      { data: items, error: null },
      { data: { id: purchaseOrder.id, pdf_url: `${orderingUser.company_id}/${purchaseOrder.id}/PO-202603-00001.pdf` }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/pdf/route')
    const response = await POST(
      request(`http://localhost:3000/api/purchase-orders/${purchaseOrder.id}/pdf`, 'POST'),
      { params: Promise.resolve({ id: purchaseOrder.id }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.pdfUrl).toBe('https://example.com/download.pdf')
    expect(mockRenderPurchaseOrderPdf).toHaveBeenCalledTimes(1)
    expect(supabaseMock.upload).toHaveBeenCalledWith(
      `${orderingUser.company_id}/${purchaseOrder.id}/PO-202603-00001.pdf`,
      expect.any(Uint8Array),
      expect.objectContaining({
        contentType: 'application/pdf',
        upsert: true,
      })
    )
    expect(supabaseMock.calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: 'purchase_orders',
          method: 'update',
        }),
      ])
    )
  })

  it('returns 403 for other-company users', async () => {
    mockGetCurrentUser.mockResolvedValue(outsiderUser)
    supabaseMock.setResults([{ data: purchaseOrder, error: null }])

    const { POST } = await import('@/app/api/purchase-orders/[id]/pdf/route')
    const response = await POST(
      request(`http://localhost:3000/api/purchase-orders/${purchaseOrder.id}/pdf`, 'POST'),
      { params: Promise.resolve({ id: purchaseOrder.id }) }
    )

    expect(response.status).toBe(403)
  })
})

describe('GET /api/purchase-orders/[id]/pdf', () => {
  it('returns a signed URL for an existing PDF', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.createSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://example.com/download.pdf' },
      error: null,
    })
    supabaseMock.setResults([
      {
        data: {
          id: purchaseOrder.id,
          ordering_company_id: purchaseOrder.ordering_company_id,
          receiving_company_id: purchaseOrder.receiving_company_id,
          pdf_url: `${orderingUser.company_id}/${purchaseOrder.id}/PO-202603-00001.pdf`,
        },
        error: null,
      },
    ])

    const { GET } = await import('@/app/api/purchase-orders/[id]/pdf/route')
    const response = await GET(
      request(`http://localhost:3000/api/purchase-orders/${purchaseOrder.id}/pdf`, 'GET'),
      { params: Promise.resolve({ id: purchaseOrder.id }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.downloadUrl).toBe('https://example.com/download.pdf')
    expect(supabaseMock.createSignedUrl).toHaveBeenCalledWith(
      `${orderingUser.company_id}/${purchaseOrder.id}/PO-202603-00001.pdf`,
      3600
    )
  })

  it('returns 404 when pdf_url is not set', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      {
        data: {
          id: purchaseOrder.id,
          ordering_company_id: purchaseOrder.ordering_company_id,
          receiving_company_id: purchaseOrder.receiving_company_id,
          pdf_url: null,
        },
        error: null,
      },
    ])

    const { GET } = await import('@/app/api/purchase-orders/[id]/pdf/route')
    const response = await GET(
      request(`http://localhost:3000/api/purchase-orders/${purchaseOrder.id}/pdf`, 'GET'),
      { params: Promise.resolve({ id: purchaseOrder.id }) }
    )

    expect(response.status).toBe(404)
  })
})
