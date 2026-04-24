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

  const chainMethods = ['select', 'insert', 'update', 'eq', 'order'] as const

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
    from: vi.fn((table: string) => buildChain(table)),
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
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
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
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
  total_amount: 110000,
  status: 'issued',
  payment_confirmed_at: null,
}

function postRequest(url: string, body?: object) {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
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

describe('POST /api/invoices/[id]/payments', () => {
  it('creates a payment record for an issued invoice', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    supabaseMock.setResults([
      { data: invoice, error: null },
      {
        data: {
          id: 'pymnt_TEST00000000000001',
          invoice_id: invoice.id,
          amount: 50000,
          payment_date: '2026-03-31',
          payment_method: 'bank_transfer',
          notes: '一部入金',
          recorded_by_user_id: user.user_id,
          created_at: '2026-03-31T00:00:00Z',
        },
        error: null,
      },
    ])

    const { POST } = await import('@/app/api/invoices/[id]/payments/route')
    const response = await POST(
      postRequest(`http://localhost:3000/api/invoices/${invoice.id}/payments`, {
        amount: 50000,
        paymentDate: '2026-03-31',
        paymentMethod: 'bank_transfer',
        notes: '一部入金',
      }),
      { params: Promise.resolve({ id: invoice.id }) }
    )

    expect(response.status).toBe(201)
  })
})

describe('POST /api/invoices/[id]/confirm-payment', () => {
  it('confirms the payment when total paid amount reaches invoice total', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    supabaseMock.setResults([
      { data: invoice, error: null },
      { data: [{ amount: 50000 }, { amount: 60000 }], error: null },
      {
        data: {
          ...invoice,
          status: 'payment_confirmed',
          payment_confirmed_at: '2026-03-31T01:00:00Z',
        },
        error: null,
      },
    ])

    const { POST } = await import('@/app/api/invoices/[id]/confirm-payment/route')
    const response = await POST(
      postRequest(`http://localhost:3000/api/invoices/${invoice.id}/confirm-payment`),
      { params: Promise.resolve({ id: invoice.id }) }
    )

    expect(response.status).toBe(200)
  })

  it('rejects confirmation when payments are insufficient', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    supabaseMock.setResults([
      { data: invoice, error: null },
      { data: [{ amount: 50000 }], error: null },
    ])

    const { POST } = await import('@/app/api/invoices/[id]/confirm-payment/route')
    const response = await POST(
      postRequest(`http://localhost:3000/api/invoices/${invoice.id}/confirm-payment`),
      { params: Promise.resolve({ id: invoice.id }) }
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: 'Total payments must be at least the invoice total amount',
    })
  })
})
