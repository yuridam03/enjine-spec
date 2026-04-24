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

  function nextResult() {
    const result = results[resultIndex] ?? { data: null, error: null }
    resultIndex += 1
    return result
  }

  const chainMethods = ['select', 'update', 'insert', 'eq', 'order'] as const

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
    from: vi.fn((table: string) => buildChain(table)),
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      upload.mockReset()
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
      }),
    },
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

const mockRenderInvoicePdf = vi.fn()
vi.mock('@/lib/invoice/pdf', () => ({
  renderInvoicePdf: (...args: unknown[]) => mockRenderInvoicePdf(...args),
}))

const user = {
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

const invoice = {
  id: 'inv_TEST000000000000000001',
  company_id: user.company_id,
  client_company_id: 'cmp_TEST000000000000000002',
  client_name: '請求先会社',
  client_address: '東京都港区',
  project_id: null,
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
  created_by_user_id: user.user_id,
  created_at: '2026-03-19T00:00:00Z',
  updated_at: '2026-03-19T00:00:00Z',
}

const company = {
  id: user.company_id,
  name: '発行元会社',
  address: '東京都渋谷区1-1-1',
  invoice_registration_number: 'T1234567890123',
}

const items = [
  {
    id: 'invitm_TEST00000000000001',
    invoice_id: invoice.id,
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

function request(url: string) {
  return new NextRequest(url, { method: 'POST' })
}

beforeEach(() => {
  mockGetCurrentUser.mockReset()
  mockRenderInvoicePdf.mockReset()
  supabaseMock.reset()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('POST /api/invoices/[id]/issue', () => {
  it('issues a draft invoice, uploads the PDF, and persists snapshots', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    mockRenderInvoicePdf.mockResolvedValue(new Uint8Array(Buffer.from('%PDF-invoice')))
    supabaseMock.upload.mockResolvedValue({ data: { path: 'ignored' }, error: null })
    supabaseMock.setResults([
      { data: invoice, error: null },
      { data: items, error: null },
      { data: company, error: null },
      {
        data: {
          ...invoice,
          status: 'issued',
          pdf_url: `${user.company_id}/${invoice.id}/${invoice.invoice_number}.pdf`,
          issuer_name: company.name,
          issuer_address: company.address,
          issuer_registration_number: company.invoice_registration_number,
          client_name_snapshot: invoice.client_name,
          client_address_snapshot: invoice.client_address,
          issued_at: '2026-03-19T01:00:00Z',
        },
        error: null,
      },
    ])

    const { POST } = await import('@/app/api/invoices/[id]/issue/route')
    const response = await POST(request(`http://localhost:3000/api/invoices/${invoice.id}/issue`), {
      params: Promise.resolve({ id: invoice.id }),
    })

    expect(response.status).toBe(200)
    expect(mockRenderInvoicePdf).toHaveBeenCalledTimes(1)
    expect(supabaseMock.upload).toHaveBeenCalledWith(
      `${user.company_id}/${invoice.id}/${invoice.invoice_number}.pdf`,
      expect.any(Uint8Array),
      expect.objectContaining({ contentType: 'application/pdf', upsert: true })
    )
    expect(supabaseMock.calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ table: 'invoices', method: 'update' }),
      ])
    )
  })

  it('rejects issuing without invoice registration number', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    supabaseMock.setResults([
      { data: invoice, error: null },
      { data: items, error: null },
      { data: { ...company, invoice_registration_number: null }, error: null },
    ])

    const { POST } = await import('@/app/api/invoices/[id]/issue/route')
    const response = await POST(request(`http://localhost:3000/api/invoices/${invoice.id}/issue`), {
      params: Promise.resolve({ id: invoice.id }),
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: 'Invoice registration number is required before issuing',
    })
  })
})

describe('POST /api/invoices/[id]/cancel', () => {
  it('cancels an issued invoice when no payments exist', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    supabaseMock.setResults([
      { data: { ...invoice, status: 'issued' }, error: null },
      { data: [], error: null },
      { data: { ...invoice, status: 'cancelled' }, error: null },
    ])

    const { POST } = await import('@/app/api/invoices/[id]/cancel/route')
    const response = await POST(request(`http://localhost:3000/api/invoices/${invoice.id}/cancel`), {
      params: Promise.resolve({ id: invoice.id }),
    })

    expect(response.status).toBe(200)
  })

  it('rejects cancellation when payment records exist', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    supabaseMock.setResults([
      { data: { ...invoice, status: 'issued' }, error: null },
      { data: [{ id: 'pymnt_TEST00000000000001' }], error: null },
    ])

    const { POST } = await import('@/app/api/invoices/[id]/cancel/route')
    const response = await POST(request(`http://localhost:3000/api/invoices/${invoice.id}/cancel`), {
      params: Promise.resolve({ id: invoice.id }),
    })

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      error: 'Cannot cancel an invoice with payment records',
    })
  })
})
