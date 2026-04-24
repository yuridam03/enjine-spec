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
    'order',
    'range',
    'ilike',
    'gte',
    'lte',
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

const issuerUser = {
  user_id: 'usr_TEST000000000000000001',
  company_id: 'cmp_TEST000000000000000001',
  auth_provider: 'line' as const,
  line_user_id: 'U_issuer',
  role: 'admin' as const,
  phone_verified: true,
  phone_verified_at: Date.now(),
  iat: 0,
  exp: 0,
}

const issuerCompany = {
  id: issuerUser.company_id,
  name: '発行元会社',
  address: '東京都渋谷区1-1-1',
  invoice_registration_number: 'T1234567890123',
  status: 'active',
}

const clientCompany = {
  id: 'cmp_TEST000000000000000002',
  name: '請求先会社',
  address: '東京都港区2-2-2',
}

const invoiceRow = {
  id: 'inv_TEST000000000000000001',
  company_id: issuerUser.company_id,
  client_company_id: clientCompany.id,
  client_name: clientCompany.name,
  client_address: clientCompany.address,
  project_id: 'prj_TEST000000000000000001',
  order_id: null,
  invoice_number: 'INV-00001',
  issue_date: '2026-03-19',
  due_date: '2026-03-31',
  status: 'draft',
  subtotal_amount: 100000,
  tax_amount_8: 0,
  tax_amount_10: 10000,
  total_amount: 110000,
  notes: null,
  pdf_url: null,
  issuer_name: null,
  issuer_address: null,
  issuer_registration_number: null,
  client_name_snapshot: null,
  client_address_snapshot: null,
  issued_at: null,
  payment_confirmed_at: null,
  created_by_user_id: issuerUser.user_id,
  created_at: '2026-03-19T00:00:00Z',
  updated_at: '2026-03-19T00:00:00Z',
}

const invoiceItems = [
  {
    id: 'invitm_TEST00000000000001',
    invoice_id: invoiceRow.id,
    description: '足場工事',
    quantity: 1,
    unit: '式',
    unit_price: 100000,
    tax_rate: 10,
    amount: 100000,
    sort_order: 0,
    created_at: '2026-03-19T00:00:00Z',
  },
]

const paymentRecords = [
  {
    id: 'pymnt_TEST00000000000001',
    invoice_id: invoiceRow.id,
    amount: 50000,
    payment_date: '2026-03-31',
    payment_method: 'bank_transfer',
    notes: '一部入金',
    recorded_by_user_id: issuerUser.user_id,
    created_at: '2026-03-31T00:00:00Z',
  },
]

function postRequest(body: object) {
  return new NextRequest('http://localhost:3000/api/invoices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function getRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

function patchRequest(id: string, body: object) {
  return new NextRequest(`http://localhost:3000/api/invoices/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function deleteRequest(id: string) {
  return new NextRequest(`http://localhost:3000/api/invoices/${id}`, { method: 'DELETE' })
}

beforeEach(() => {
  mockGetCurrentUser.mockReset()
  supabaseMock.reset()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('POST /api/invoices', () => {
  it('creates an invoice with generated number and calculated totals', async () => {
    mockGetCurrentUser.mockResolvedValue(issuerUser)
    supabaseMock.rpc.mockResolvedValue({ data: 'INV-00001', error: null })
    supabaseMock.setResults([
      { data: issuerCompany, error: null },
      { data: clientCompany, error: null },
      { data: invoiceRow, error: null },
      { data: invoiceItems, error: null },
    ])

    const { POST } = await import('@/app/api/invoices/route')
    const response = await POST(
      postRequest({
        clientCompanyId: clientCompany.id,
        clientName: clientCompany.name,
        clientAddress: clientCompany.address,
        projectId: invoiceRow.project_id,
        issueDate: '2026-03-19',
        dueDate: '2026-03-31',
        items: [
          {
            description: '足場工事',
            quantity: 1,
            unit: '式',
            unitPrice: 100000,
            taxRate: 10,
          },
        ],
      })
    )

    expect(response.status).toBe(201)
    const body = await response.json()
    expect(body.invoice.invoiceNumber).toBe('INV-00001')
    expect(body.invoice.totalAmount).toBe(110000)
    expect(body.invoice.items).toHaveLength(1)
  })

  it('returns 403 when company is not active', async () => {
    mockGetCurrentUser.mockResolvedValue(issuerUser)
    supabaseMock.setResults([{ data: { ...issuerCompany, status: 'pending' }, error: null }])

    const { POST } = await import('@/app/api/invoices/route')
    const response = await POST(
      postRequest({
        clientName: '取引先',
        issueDate: '2026-03-19',
        items: [{ description: '工事', quantity: 1, unit: '式', unitPrice: 1000, taxRate: 10 }],
      })
    )

    expect(response.status).toBe(403)
  })
})

describe('GET /api/invoices', () => {
  it('lists invoices with filters and pagination', async () => {
    mockGetCurrentUser.mockResolvedValue(issuerUser)
    supabaseMock.setResults([{ data: [invoiceRow], error: null }])

    const { GET } = await import('@/app/api/invoices/route')
    const response = await GET(
      getRequest(
        'http://localhost:3000/api/invoices?status=draft&client_name=請求先&issue_date_from=2026-03-01&issue_date_to=2026-03-31&page=2&per_page=10&sort=total_amount_desc'
      )
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.invoices).toHaveLength(1)
    expect(supabaseMock.calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ table: 'invoices', method: 'eq', args: ['company_id', issuerUser.company_id] }),
        expect.objectContaining({ table: 'invoices', method: 'eq', args: ['status', 'draft'] }),
        expect.objectContaining({ table: 'invoices', method: 'ilike', args: ['client_name', '%請求先%'] }),
        expect.objectContaining({ table: 'invoices', method: 'gte', args: ['issue_date', '2026-03-01'] }),
        expect.objectContaining({ table: 'invoices', method: 'lte', args: ['issue_date', '2026-03-31'] }),
        expect.objectContaining({ table: 'invoices', method: 'order', args: ['total_amount', { ascending: false }] }),
        expect.objectContaining({ table: 'invoices', method: 'range', args: [10, 19] }),
      ])
    )
  })
})

describe('GET /api/invoices/[id]', () => {
  it('returns detail with items and payment records', async () => {
    mockGetCurrentUser.mockResolvedValue(issuerUser)
    supabaseMock.setResults([
      { data: invoiceRow, error: null },
      { data: invoiceItems, error: null },
      { data: paymentRecords, error: null },
    ])

    const { GET } = await import('@/app/api/invoices/[id]/route')
    const response = await GET(getRequest(`http://localhost:3000/api/invoices/${invoiceRow.id}`), {
      params: Promise.resolve({ id: invoiceRow.id }),
    })

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.invoice.items).toHaveLength(1)
    expect(body.invoice.paymentRecords).toHaveLength(1)
  })
})

describe('PATCH /api/invoices/[id]', () => {
  it('updates a draft invoice via rpc transaction', async () => {
    mockGetCurrentUser.mockResolvedValue(issuerUser)
    supabaseMock.setResults([{ data: invoiceRow, error: null }])
    supabaseMock.rpc.mockResolvedValue({
      data: {
        invoice: {
          ...invoiceRow,
          notes: '更新後備考',
          subtotal_amount: 80000,
          tax_amount_8: 6400,
          tax_amount_10: 0,
          total_amount: 86400,
          updated_at: '2026-03-19T01:00:00Z',
        },
        items: [
          {
            ...invoiceItems[0],
            description: '更新明細',
            quantity: 2,
            unit_price: 40000,
            tax_rate: 8,
            amount: 80000,
          },
        ],
      },
      error: null,
    })

    const { PATCH } = await import('@/app/api/invoices/[id]/route')
    const response = await PATCH(
      patchRequest(invoiceRow.id, {
        updatedAt: invoiceRow.updated_at,
        notes: '更新後備考',
        items: [{ description: '更新明細', quantity: 2, unit: '人工', unitPrice: 40000, taxRate: 8 }],
      }),
      { params: Promise.resolve({ id: invoiceRow.id }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.invoice.taxAmount8).toBe(6400)
    expect(supabaseMock.rpc).toHaveBeenCalledWith(
      'replace_invoice_draft',
      expect.objectContaining({
        p_invoice_id: invoiceRow.id,
        p_updated_at: invoiceRow.updated_at,
        p_notes: '更新後備考',
      })
    )
  })

  it('returns 403 for non-draft invoices', async () => {
    mockGetCurrentUser.mockResolvedValue(issuerUser)
    supabaseMock.setResults([{ data: { ...invoiceRow, status: 'issued' }, error: null }])

    const { PATCH } = await import('@/app/api/invoices/[id]/route')
    const response = await PATCH(
      patchRequest(invoiceRow.id, {
        updatedAt: invoiceRow.updated_at,
        notes: '更新不可',
        items: [{ description: '工事', quantity: 1, unit: '式', unitPrice: 1000, taxRate: 10 }],
      }),
      { params: Promise.resolve({ id: invoiceRow.id }) }
    )

    expect(response.status).toBe(403)
  })
})

describe('DELETE /api/invoices/[id]', () => {
  it('deletes a draft invoice', async () => {
    mockGetCurrentUser.mockResolvedValue(issuerUser)
    supabaseMock.setResults([{ data: invoiceRow, error: null }, { data: null, error: null }])

    const { DELETE } = await import('@/app/api/invoices/[id]/route')
    const response = await DELETE(deleteRequest(invoiceRow.id), {
      params: Promise.resolve({ id: invoiceRow.id }),
    })

    expect(response.status).toBe(204)
  })
})
