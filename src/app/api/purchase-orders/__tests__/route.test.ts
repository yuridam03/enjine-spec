/**
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown }[] = []
  let resultIndex = 0

  function nextResult() {
    const result = results[resultIndex] ?? { data: null, error: null }
    resultIndex += 1
    return result
  }

  const chainMethods = [
    'select',
    'insert',
    'update',
    'delete',
    'eq',
    'or',
    'in',
    'order',
    'range',
  ] as const

  function buildChain(table: string): Record<string, unknown> {
    const chain: Record<string, unknown> = {}

    for (const method of chainMethods) {
      chain[method] = (...args: unknown[]) => {
        calls.push({ table, method, args })
        return chain
      }
    }

    chain.single = async () => nextResult()
    chain.maybeSingle = async () => nextResult()
    chain.then = (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
      Promise.resolve(nextResult()).then(resolve, reject)

    return chain
  }

  const from = vi.fn((table: string) => buildChain(table))
  const rpc = vi.fn()

  return {
    calls,
    from,
    rpc,
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      from.mockClear()
      rpc.mockReset()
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
    rpc: supabaseMock.rpc,
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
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

const receivingUser = {
  ...orderingUser,
  user_id: 'usr_TEST000000000000000002',
  company_id: 'cmp_TEST000000000000000002',
}

const outsiderUser = {
  ...orderingUser,
  user_id: 'usr_TEST000000000000000003',
  company_id: 'cmp_TEST000000000000000003',
}

const applicationRow = {
  id: 'apl_TEST000000000000000001',
  project_id: 'prj_TEST000000000000000001',
  applicant_company_id: 'cmp_TEST000000000000000002',
  status: 'approved',
}

const projectRow = {
  id: 'prj_TEST000000000000000001',
  company_id: 'cmp_TEST000000000000000001',
  title: 'テスト案件',
  description: '案件説明',
  location: '東京都',
  start_date: '2026-03-18',
  end_date: '2026-03-31',
}

const createdOrderRow = {
  id: 'po_TEST000000000000000001',
  order_number: 'PO-202603-00001',
  application_id: applicationRow.id,
  project_id: projectRow.id,
  ordering_company_id: orderingUser.company_id,
  receiving_company_id: receivingUser.company_id,
  created_by_user_id: orderingUser.user_id,
  title: '新規発注書',
  description: null,
  work_location: null,
  work_period_start: null,
  work_period_end: null,
  payment_terms: null,
  payment_information: null,
  delivery_conditions: null,
  special_conditions: null,
  subtotal_amount: 0,
  tax_amount: 0,
  total_amount: 0,
  status: 'draft',
  sent_at: null,
  approved_at: null,
  approved_by_user_id: null,
  rejection_reason: null,
  pdf_url: null,
  created_at: '2026-03-18T00:00:00Z',
  updated_at: '2026-03-18T00:00:00Z',
}

const createdItems = [
  {
    id: 'poi_TEST000000000000000001',
    purchase_order_id: createdOrderRow.id,
    description: '足場工事',
    quantity: 2,
    unit: '式',
    unit_price: 100000,
    tax_rate: 10,
    amount: 200000,
    sort_order: 0,
    created_at: '2026-03-18T00:00:00Z',
    updated_at: '2026-03-18T00:00:00Z',
  },
]

function postRequest(body: object) {
  return new NextRequest('http://localhost:3000/api/purchase-orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function getRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

function putRequest(id: string, body: object) {
  return new NextRequest(`http://localhost:3000/api/purchase-orders/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function deleteRequest(id: string) {
  return new NextRequest(`http://localhost:3000/api/purchase-orders/${id}`, {
    method: 'DELETE',
  })
}

beforeEach(() => {
  mockGetCurrentUser.mockReset()
  supabaseMock.reset()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('POST /api/purchase-orders', () => {
  it('creates a purchase order successfully', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.rpc.mockResolvedValue({ data: 'PO-202603-00001', error: null })
    supabaseMock.setResults([
      { data: applicationRow, error: null },
      { data: projectRow, error: null },
      {
        data: {
          ...createdOrderRow,
          payment_information: '振込先: テスト銀行',
        },
        error: null,
      },
      { data: createdItems, error: null },
      {
        data: {
          ...createdOrderRow,
          payment_information: '振込先: テスト銀行',
          subtotal_amount: 200000,
          tax_amount: 20000,
          total_amount: 220000,
        },
        error: null,
      },
    ])

    const { POST } = await import('@/app/api/purchase-orders/route')
    const response = await POST(
      postRequest({
        applicationId: applicationRow.id,
        title: '新規発注書',
        paymentInformation: '振込先: テスト銀行',
        items: [
          {
            description: '足場工事',
            quantity: 2,
            unit: '式',
            unitPrice: 100000,
            taxRate: 10,
          },
        ],
      })
    )

    expect(response.status).toBe(201)
    const body = await response.json()
    expect(body.purchaseOrder.orderNumber).toBe('PO-202603-00001')
    expect(body.purchaseOrder.totalAmount).toBe(220000)
    expect(body.purchaseOrder.paymentInformation).toBe('振込先: テスト銀行')
    expect(body.purchaseOrder.items).toHaveLength(1)
  })

  it('returns 400 when application is not approved', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      { data: { ...applicationRow, status: 'pending' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/route')
    const response = await POST(
      postRequest({
        applicationId: applicationRow.id,
        title: '新規発注書',
        items: [],
      })
    )

    expect(response.status).toBe(400)
  })

  it('returns 400 when application and project are inconsistent', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      { data: { ...applicationRow, project_id: 'prj_TEST000000000000000009' }, error: null },
      { data: projectRow, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/route')
    const response = await POST(
      postRequest({
        applicationId: applicationRow.id,
        title: '新規発注書',
        items: [],
      })
    )

    expect(response.status).toBe(400)
  })
})

describe('GET /api/purchase-orders', () => {
  it('lists purchase orders with role/status filters and join data', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      {
        data: [
          {
            ...createdOrderRow,
            subtotal_amount: 200000,
            tax_amount: 20000,
            total_amount: 220000,
            ordering_company: { id: orderingUser.company_id, name: '発注会社' },
            receiving_company: { id: receivingUser.company_id, name: '受注会社' },
            project: { id: projectRow.id, title: 'テスト案件' },
          },
        ],
        error: null,
      },
    ])

    const { GET } = await import('@/app/api/purchase-orders/route')
    const response = await GET(
      getRequest('http://localhost:3000/api/purchase-orders?role=ordering&status=draft&page=2&limit=10')
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.purchaseOrders).toHaveLength(1)
    expect(body.purchaseOrders[0].orderingCompany.name).toBe('発注会社')
    expect(body.purchaseOrders[0].project.title).toBe('テスト案件')

    expect(supabaseMock.calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: 'purchase_orders',
          method: 'eq',
          args: ['ordering_company_id', orderingUser.company_id],
        }),
        expect.objectContaining({
          table: 'purchase_orders',
          method: 'eq',
          args: ['status', 'draft'],
        }),
        expect.objectContaining({
          table: 'purchase_orders',
          method: 'range',
          args: [10, 19],
        }),
      ])
    )
  })

  it('applies own-company scope when role is omitted', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([{ data: [], error: null }])

    const { GET } = await import('@/app/api/purchase-orders/route')
    const response = await GET(getRequest('http://localhost:3000/api/purchase-orders'))

    expect(response.status).toBe(200)
    expect(supabaseMock.calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: 'purchase_orders',
          method: 'or',
          args: [
            `ordering_company_id.eq.${orderingUser.company_id},receiving_company_id.eq.${orderingUser.company_id}`,
          ],
        }),
      ])
    )
  })
})

describe('GET /api/purchase-orders/[id]', () => {
  it('returns detail for accessible purchase order', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      {
        data: {
          ...createdOrderRow,
          ordering_company: {
            id: orderingUser.company_id,
            name: '発注会社',
            address: '東京都',
            contact_info: '03-1111-1111',
          },
          receiving_company: {
            id: receivingUser.company_id,
            name: '受注会社',
            address: '大阪府',
            contact_info: '06-2222-2222',
          },
          project: {
            id: projectRow.id,
            title: 'テスト案件',
            description: '案件説明',
            location: '東京都',
            start_date: '2026-03-18',
            end_date: '2026-03-31',
          },
          created_by_user: { id: orderingUser.user_id, display_name: '発注担当' },
        },
        error: null,
      },
      { data: createdItems, error: null },
    ])

    const { GET } = await import('@/app/api/purchase-orders/[id]/route')
    const response = await GET(
      getRequest(`http://localhost:3000/api/purchase-orders/${createdOrderRow.id}`),
      { params: Promise.resolve({ id: createdOrderRow.id }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.purchaseOrder.createdByUser.displayName).toBe('発注担当')
    expect(body.purchaseOrder.paymentInformation).toBeNull()
    expect(body.purchaseOrder.items).toHaveLength(1)
  })

  it('returns 403 for inaccessible purchase order', async () => {
    mockGetCurrentUser.mockResolvedValue(outsiderUser)
    supabaseMock.setResults([
      { data: createdOrderRow, error: null },
    ])

    const { GET } = await import('@/app/api/purchase-orders/[id]/route')
    const response = await GET(
      getRequest(`http://localhost:3000/api/purchase-orders/${createdOrderRow.id}`),
      { params: Promise.resolve({ id: createdOrderRow.id }) }
    )

    expect(response.status).toBe(403)
  })
})

describe('PUT /api/purchase-orders/[id]', () => {
  it('updates draft purchase order through rpc transaction', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      { data: createdOrderRow, error: null },
    ])
    supabaseMock.rpc.mockResolvedValue({
      data: {
        purchase_order: {
          ...createdOrderRow,
          subtotal_amount: 150000,
          tax_amount: 12000,
          total_amount: 162000,
          title: '更新後発注書',
          payment_information: '振込先: テスト銀行',
          updated_at: '2026-03-18T01:00:00Z',
        },
        items: [
          {
            ...createdItems[0],
            description: '更新明細',
            quantity: 3,
            unit_price: 50000,
            amount: 150000,
            tax_rate: 8,
          },
        ],
      },
      error: null,
    })

    const { PUT } = await import('@/app/api/purchase-orders/[id]/route')
    const response = await PUT(
      putRequest(createdOrderRow.id, {
        updatedAt: createdOrderRow.updated_at,
        title: '更新後発注書',
        paymentInformation: '振込先: テスト銀行',
        items: [
          {
            description: '更新明細',
            quantity: 3,
            unit: '人工',
            unitPrice: 50000,
            taxRate: 8,
          },
        ],
      }),
      { params: Promise.resolve({ id: createdOrderRow.id }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.purchaseOrder.taxAmount).toBe(12000)
    expect(body.purchaseOrder.items[0].description).toBe('更新明細')
    expect(body.purchaseOrder.paymentInformation).toBe('振込先: テスト銀行')
    expect(supabaseMock.rpc).toHaveBeenCalledWith(
      'replace_purchase_order_draft',
      expect.objectContaining({
        p_purchase_order_id: createdOrderRow.id,
        p_updated_at: createdOrderRow.updated_at,
        p_title: '更新後発注書',
        p_description: null,
        p_work_location: null,
        p_work_period_start: null,
        p_work_period_end: null,
        p_payment_terms: null,
        p_payment_information: '振込先: テスト銀行',
        p_delivery_conditions: null,
        p_special_conditions: null,
      })
    )
  })

  it('returns 500 when rpc transaction fails', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([{ data: createdOrderRow, error: null }])
    supabaseMock.rpc.mockResolvedValue({
      data: null,
      error: { message: 'transaction failed' },
    })

    const { PUT } = await import('@/app/api/purchase-orders/[id]/route')
    const response = await PUT(
      putRequest(createdOrderRow.id, {
        updatedAt: createdOrderRow.updated_at,
        title: '更新後発注書',
        items: [
          {
            description: '更新明細',
            quantity: 3,
            unit: '人工',
            unitPrice: 50000,
            taxRate: 8,
          },
        ],
      }),
      { params: Promise.resolve({ id: createdOrderRow.id }) }
    )

    expect(response.status).toBe(500)
  })

  it('returns 409 when optimistic lock conflicts', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      { data: createdOrderRow, error: null },
    ])

    const { PUT } = await import('@/app/api/purchase-orders/[id]/route')
    const response = await PUT(
      putRequest(createdOrderRow.id, {
        updatedAt: '2026-03-17T23:59:59Z',
        title: '更新後発注書',
        items: [],
      }),
      { params: Promise.resolve({ id: createdOrderRow.id }) }
    )

    expect(response.status).toBe(409)
  })

  it('returns 403 when purchase order is not draft', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      { data: { ...createdOrderRow, status: 'sent' }, error: null },
    ])

    const { PUT } = await import('@/app/api/purchase-orders/[id]/route')
    const response = await PUT(
      putRequest(createdOrderRow.id, {
        updatedAt: createdOrderRow.updated_at,
        title: '更新後発注書',
        items: [],
      }),
      { params: Promise.resolve({ id: createdOrderRow.id }) }
    )

    expect(response.status).toBe(403)
  })

  it('returns 400 when items are omitted on update', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([{ data: createdOrderRow, error: null }])

    const { PUT } = await import('@/app/api/purchase-orders/[id]/route')
    const response = await PUT(
      putRequest(createdOrderRow.id, {
        updatedAt: createdOrderRow.updated_at,
        title: '更新後発注書',
      }),
      { params: Promise.resolve({ id: createdOrderRow.id }) }
    )

    expect(response.status).toBe(400)
  })
})

describe('DELETE /api/purchase-orders/[id]', () => {
  it('deletes draft purchase order', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      { data: createdOrderRow, error: null },
      { data: null, error: null },
    ])

    const { DELETE } = await import('@/app/api/purchase-orders/[id]/route')
    const response = await DELETE(
      deleteRequest(createdOrderRow.id),
      { params: Promise.resolve({ id: createdOrderRow.id }) }
    )

    expect(response.status).toBe(204)
  })

  it('returns 403 for non-draft purchase order', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      { data: { ...createdOrderRow, status: 'approved' }, error: null },
    ])

    const { DELETE } = await import('@/app/api/purchase-orders/[id]/route')
    const response = await DELETE(
      deleteRequest(createdOrderRow.id),
      { params: Promise.resolve({ id: createdOrderRow.id }) }
    )

    expect(response.status).toBe(403)
  })
})

describe('GET /api/applications/approved', () => {
  it('returns approved applications for projects owned by current company', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingUser)
    supabaseMock.setResults([
      {
        data: [
          {
            id: projectRow.id,
            title: projectRow.title,
            description: projectRow.description,
            location: projectRow.location,
            start_date: projectRow.start_date,
            end_date: projectRow.end_date,
            compensation: '月給40万円',
          },
        ],
        error: null,
      },
      {
        data: [
          {
            id: applicationRow.id,
            project_id: projectRow.id,
            applicant_company_id: receivingUser.company_id,
          },
        ],
        error: null,
      },
      {
        data: [{ id: receivingUser.company_id, name: '受注会社' }],
        error: null,
      },
    ])

    const { GET } = await import('@/app/api/applications/approved/route')
    const response = await GET(getRequest('http://localhost:3000/api/applications/approved'))

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.applications).toEqual([
      {
        id: applicationRow.id,
        project: {
          id: projectRow.id,
          title: projectRow.title,
          description: projectRow.description,
          location: projectRow.location,
          startDate: projectRow.start_date,
          endDate: projectRow.end_date,
          compensation: '月給40万円',
        },
        applicantCompany: { id: receivingUser.company_id, name: '受注会社' },
      },
    ])
  })
})
