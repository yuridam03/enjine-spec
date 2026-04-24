/**
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

function createSupabaseMock() {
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

  function buildChain() {
    const chain: Record<string, unknown> = {}
    for (const method of chainMethods) {
      chain[method] = () => chain
    }
    chain.single = async () => nextResult()
    chain.then = (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
      Promise.resolve(nextResult()).then(resolve, reject)
    return chain
  }

  return {
    upload,
    createSignedUrl,
    from: vi.fn(() => buildChain()),
    reset() {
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
  invoice_number: 'INV-00001',
  client_name: '請求先会社',
  client_address: '東京都港区',
  issue_date: '2026-03-19',
  due_date: '2026-03-31',
  status: 'draft',
  subtotal_amount: 100000,
  tax_amount_8: 0,
  tax_amount_10: 10000,
  total_amount: 110000,
  notes: null,
  pdf_url: null,
  issuer_name: '発行元会社',
  issuer_address: '東京都渋谷区1-1-1',
  issuer_registration_number: 'T1234567890123',
  client_name_snapshot: '請求先会社',
  client_address_snapshot: '東京都港区',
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

function getRequest(url: string) {
  return new NextRequest(url, { method: 'GET' })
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

describe('GET /api/invoices/[id]/pdf', () => {
  it('returns a preview PDF stream for draft invoices without uploading', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    mockRenderInvoicePdf.mockResolvedValue(new Uint8Array(Buffer.from('%PDF-draft')))
    supabaseMock.setResults([{ data: invoice, error: null }, { data: items, error: null }])

    const { GET } = await import('@/app/api/invoices/[id]/pdf/route')
    const response = await GET(getRequest(`http://localhost:3000/api/invoices/${invoice.id}/pdf`), {
      params: Promise.resolve({ id: invoice.id }),
    })

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/pdf')
    expect(supabaseMock.upload).not.toHaveBeenCalled()
  })

  it('redirects to a signed URL when an issued invoice already has a stored PDF', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    supabaseMock.createSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://example.com/invoice.pdf' },
      error: null,
    })
    supabaseMock.setResults([
      {
        data: {
          ...invoice,
          status: 'issued',
          pdf_url: `${user.company_id}/${invoice.id}/${invoice.invoice_number}.pdf`,
        },
        error: null,
      },
    ])

    const { GET } = await import('@/app/api/invoices/[id]/pdf/route')
    const response = await GET(getRequest(`http://localhost:3000/api/invoices/${invoice.id}/pdf`), {
      params: Promise.resolve({ id: invoice.id }),
    })

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('https://example.com/invoice.pdf')
  })
})
