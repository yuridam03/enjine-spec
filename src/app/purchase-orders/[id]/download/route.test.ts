/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

function createSupabaseMock() {
  let results: { data: unknown; error: unknown }[] = []
  let resultIndex = 0
  const createSignedUrl = vi.fn()

  function nextResult() {
    const result = results[resultIndex] ?? { data: null, error: null }
    resultIndex += 1
    return result
  }

  function buildChain() {
    const chain: Record<string, unknown> = {}
    chain.select = vi.fn(() => chain)
    chain.eq = vi.fn(() => chain)
    chain.single = async () => nextResult()
    chain.then = (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
      Promise.resolve(nextResult()).then(resolve, reject)
    return chain
  }

  return {
    from: vi.fn(() => buildChain()),
    storage: {
      from: vi.fn(() => ({
        createSignedUrl,
      })),
    },
    createSignedUrl,
    setResults(nextResults: { data: unknown; error: unknown }[]) {
      results = nextResults
      resultIndex = 0
    },
    reset() {
      results = []
      resultIndex = 0
      this.from.mockClear()
      this.storage.from.mockClear()
      createSignedUrl.mockReset()
    },
  }
}

const supabaseMock = createSupabaseMock()
const mockGetCurrentUser = vi.fn()

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
    storage: supabaseMock.storage,
  }),
}))

const user = {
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
  ...user,
  user_id: 'usr_TEST000000000000000003',
  company_id: 'cmp_TEST000000000000000003',
}

const purchaseOrder = {
  id: 'po_TEST000000000000000001',
  ordering_company_id: user.company_id,
  receiving_company_id: 'cmp_TEST000000000000000002',
  pdf_url: `${user.company_id}/po_TEST000000000000000001/PO-202604-00001.pdf`,
}

function request(url: string) {
  return new NextRequest(url, { method: 'GET' })
}

describe('GET /purchase-orders/[id]/download', () => {
  beforeEach(() => {
    supabaseMock.reset()
    mockGetCurrentUser.mockReset()
  })

  it('redirects authorized users to a signed PDF URL', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    supabaseMock.setResults([{ data: purchaseOrder, error: null }])
    supabaseMock.createSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://example.com/purchase-order.pdf' },
      error: null,
    })

    const { GET } = await import('./route')
    const response = await GET(
      request(`http://localhost:3000/purchase-orders/${purchaseOrder.id}/download`),
      { params: Promise.resolve({ id: purchaseOrder.id }) }
    )

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('https://example.com/purchase-order.pdf')
    expect(supabaseMock.createSignedUrl).toHaveBeenCalledWith(purchaseOrder.pdf_url, 3600)
  })

  it('returns 403 when the user does not belong to either company', async () => {
    mockGetCurrentUser.mockResolvedValue(outsiderUser)
    supabaseMock.setResults([{ data: purchaseOrder, error: null }])

    const { GET } = await import('./route')
    const response = await GET(
      request(`http://localhost:3000/purchase-orders/${purchaseOrder.id}/download`),
      { params: Promise.resolve({ id: purchaseOrder.id }) }
    )

    expect(response.status).toBe(403)
    expect(supabaseMock.createSignedUrl).not.toHaveBeenCalled()
  })

  it('returns 404 when the purchase order has no PDF', async () => {
    mockGetCurrentUser.mockResolvedValue(user)
    supabaseMock.setResults([
      {
        data: {
          ...purchaseOrder,
          pdf_url: null,
        },
        error: null,
      },
    ])

    const { GET } = await import('./route')
    const response = await GET(
      request(`http://localhost:3000/purchase-orders/${purchaseOrder.id}/download`),
      { params: Promise.resolve({ id: purchaseOrder.id }) }
    )

    expect(response.status).toBe(404)
  })
})
