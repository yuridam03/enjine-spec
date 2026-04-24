/**
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown; count?: number }[] = []
  let resultIndex = 0

  function nextResult() {
    const result = results[resultIndex] ?? { data: null, error: null }
    resultIndex += 1
    return result
  }

  const chainMethods = ['select', 'insert', 'update', 'delete', 'eq', 'order'] as const

  function buildChain(table: string): Record<string, unknown> {
    const chain: Record<string, unknown> = {}
    const filters = new Map<string, unknown>()

    for (const method of chainMethods) {
      chain[method] = (...args: unknown[]) => {
        calls.push({ table, method, args })
        if (method === 'eq' && typeof args[0] === 'string') {
          filters.set(args[0], args[1])
        }
        return chain
      }
    }

    chain.single = async () => {
      if (table === 'users') {
        const userId = filters.get('id')
        if (typeof userId === 'string') {
          const userRow = latestUserRowById(userId)
          if (userRow) {
            return { data: userRow, error: null }
          }
        }
      }
      return nextResult()
    }
    chain.maybeSingle = async () => nextResult()
    chain.then = (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
      Promise.resolve(nextResult()).then(resolve, reject)

    return chain
  }

  const from = vi.fn((table: string) => buildChain(table))

  return {
    calls,
    from,
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      from.mockClear()
    },
    setResults(nextResults: { data: unknown; error: unknown; count?: number }[]) {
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

const notifyPurchaseOrderStatusChangeMock = vi.fn()
vi.mock('@/lib/purchase-orders/notifications', () => ({
  notifyPurchaseOrderStatusChange: (...args: unknown[]) => notifyPurchaseOrderStatusChangeMock(...args),
}))

const postPurchaseOrderSystemMessageMock = vi.fn()
vi.mock('@/lib/purchase-orders/chat-events', () => ({
  postPurchaseOrderSystemMessage: (...args: unknown[]) =>
    postPurchaseOrderSystemMessageMock(...args),
}))

const orderingAdmin = {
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

const orderingMember = {
  ...orderingAdmin,
  user_id: 'usr_TEST000000000000000011',
  role: 'member' as const,
}

const receivingAdmin = {
  ...orderingAdmin,
  user_id: 'usr_TEST000000000000000002',
  company_id: 'cmp_TEST000000000000000002',
}

const receivingMember = {
  ...receivingAdmin,
  user_id: 'usr_TEST000000000000000012',
  role: 'member' as const,
}

const outsiderAdmin = {
  ...orderingAdmin,
  user_id: 'usr_TEST000000000000000099',
  company_id: 'cmp_TEST000000000000000099',
}

function latestUserRowById(userId: string) {
  const users = [
    orderingAdmin,
    orderingMember,
    receivingAdmin,
    receivingMember,
    outsiderAdmin,
  ]
  const matched = users.find((user) => user.user_id === userId)
  return matched
    ? {
        id: matched.user_id,
        company_id: matched.company_id,
        role: matched.role,
      }
    : null
}

const draftOrder = {
  id: 'po_TEST000000000000000001',
  order_number: 'PO-202603-00001',
  application_id: 'apl_TEST000000000000000001',
  project_id: 'prj_TEST000000000000000001',
  ordering_company_id: orderingAdmin.company_id,
  receiving_company_id: receivingAdmin.company_id,
  created_by_user_id: orderingAdmin.user_id,
  title: '3月度 発注書',
  description: null,
  work_location: null,
  work_period_start: null,
  work_period_end: null,
  payment_terms: null,
  delivery_conditions: null,
  special_conditions: null,
  subtotal_amount: 100000,
  tax_amount: 10000,
  total_amount: 110000,
  status: 'draft',
  sent_at: null,
  approved_at: null,
  approved_by_user_id: null,
  rejection_reason: null,
  pdf_url: null,
  created_at: '2026-03-18T00:00:00Z',
  updated_at: '2026-03-18T00:00:00Z',
}

function postRequest(url: string, body?: object) {
  return new NextRequest(url, {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
}

beforeEach(() => {
  mockGetCurrentUser.mockReset()
  supabaseMock.reset()
  notifyPurchaseOrderStatusChangeMock.mockReset()
  notifyPurchaseOrderStatusChangeMock.mockResolvedValue(undefined)
  postPurchaseOrderSystemMessageMock.mockReset()
  postPurchaseOrderSystemMessageMock.mockResolvedValue({ posted: true })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('POST /api/purchase-orders/[id]/send', () => {
  it('sends a draft purchase order with item check and notification', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingMember)
    supabaseMock.setResults([
      { data: draftOrder, error: null },
      { data: null, error: null, count: 1 },
      {
        data: {
          ...draftOrder,
          status: 'sent',
          sent_at: '2026-03-18T01:00:00Z',
        },
        error: null,
      },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/send/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/send`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(200)
    expect(notifyPurchaseOrderStatusChangeMock).toHaveBeenCalledTimes(1)
    expect(postPurchaseOrderSystemMessageMock).toHaveBeenCalledWith({
      purchaseOrder: expect.objectContaining({ id: draftOrder.id, status: 'sent' }),
      actorUserId: orderingMember.user_id,
      eventType: 'sent',
    })
  })

  it('returns 400 when no items exist', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingAdmin)
    supabaseMock.setResults([
      { data: draftOrder, error: null },
      { data: null, error: null, count: 0 },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/send/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/send`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(400)
  })

  it('returns 200 when already sent', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingAdmin)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'sent' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/send/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/send`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(200)
    expect(notifyPurchaseOrderStatusChangeMock).not.toHaveBeenCalled()
    expect(postPurchaseOrderSystemMessageMock).not.toHaveBeenCalled()
  })

  it('returns 200 when concurrent send loses the update but target status is already reached', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingAdmin)
    supabaseMock.setResults([
      { data: draftOrder, error: null },
      { data: null, error: null, count: 1 },
      { data: null, error: null },
      { data: { ...draftOrder, status: 'sent' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/send/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/send`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(200)
  })

  it('returns 403 for outsider even when already sent', async () => {
    mockGetCurrentUser.mockResolvedValue(outsiderAdmin)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'sent' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/send/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/send`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(403)
  })
})

describe('POST /api/purchase-orders/[id]/approve', () => {
  it('rejects receiving member without admin role', async () => {
    mockGetCurrentUser.mockResolvedValue(receivingMember)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'sent' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/approve/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/approve`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(403)
  })

  it('approves a sent purchase order', async () => {
    mockGetCurrentUser.mockResolvedValue(receivingAdmin)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'sent' }, error: null },
      {
        data: {
          ...draftOrder,
          status: 'approved',
          approved_at: '2026-03-18T02:00:00Z',
          approved_by_user_id: receivingAdmin.user_id,
        },
        error: null,
      },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/approve/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/approve`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(200)
    expect(notifyPurchaseOrderStatusChangeMock).toHaveBeenCalledTimes(1)
    expect(postPurchaseOrderSystemMessageMock).toHaveBeenCalledWith({
      purchaseOrder: expect.objectContaining({ id: draftOrder.id, status: 'approved' }),
      actorUserId: receivingAdmin.user_id,
      eventType: 'approved',
    })
  })

  it('returns 500 when status update fails with DB error', async () => {
    mockGetCurrentUser.mockResolvedValue(receivingAdmin)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'sent' }, error: null },
      { data: null, error: { message: 'db failed' } },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/approve/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/approve`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(500)
  })
})

describe('POST /api/purchase-orders/[id]/reject', () => {
  it('requires a rejection reason', async () => {
    mockGetCurrentUser.mockResolvedValue(receivingAdmin)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'sent' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/reject/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/reject`, {}),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(400)
  })

  it('rejects oversized rejection reasons', async () => {
    mockGetCurrentUser.mockResolvedValue(receivingAdmin)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'sent' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/reject/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/reject`, {
        reason: 'あ'.repeat(1001),
      }),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(400)
    expect(notifyPurchaseOrderStatusChangeMock).not.toHaveBeenCalled()
  })

  it('rejects a sent purchase order with reason payload and notifies ordering company', async () => {
    mockGetCurrentUser.mockResolvedValue(receivingAdmin)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'sent' }, error: null },
      {
        data: {
          ...draftOrder,
          status: 'rejected',
          rejection_reason: '単価を修正してください',
        },
        error: null,
      },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/reject/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/reject`, {
        reason: '単価を修正してください',
      }),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(200)
    expect(notifyPurchaseOrderStatusChangeMock).toHaveBeenCalledTimes(1)
    expect(notifyPurchaseOrderStatusChangeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: '単価を修正してください',
      })
    )
    expect(postPurchaseOrderSystemMessageMock).toHaveBeenCalledWith({
      purchaseOrder: expect.objectContaining({ id: draftOrder.id, status: 'rejected' }),
      actorUserId: receivingAdmin.user_id,
      eventType: 'rejected',
      rejectionReason: '単価を修正してください',
    })
  })
})

describe('POST /api/purchase-orders/[id]/revert', () => {
  it('reverts rejected purchase order to draft without clearing rejection reason', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingMember)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'rejected', rejection_reason: '単価修正' }, error: null },
      { data: { ...draftOrder, status: 'draft', rejection_reason: '単価修正' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/revert/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/revert`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(200)
    const updateCall = supabaseMock.calls.find(
      (call) => call.table === 'purchase_orders' && call.method === 'update'
    )
    expect(updateCall).toBeDefined()
    expect(updateCall?.args[0]).not.toHaveProperty('rejection_reason')
  })
})

describe('POST /api/purchase-orders/[id]/complete', () => {
  it('requires ordering admin role', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingMember)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'approved' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/complete/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/complete`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(403)
  })

  it('notifies recipient when completing an approved purchase order', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingAdmin)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'approved' }, error: null },
      { data: { ...draftOrder, status: 'completed' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/complete/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/complete`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(200)
    expect(notifyPurchaseOrderStatusChangeMock).toHaveBeenCalledTimes(1)
    expect(notifyPurchaseOrderStatusChangeMock).toHaveBeenCalledWith({
      purchaseOrder: expect.objectContaining({ id: draftOrder.id, status: 'completed' }),
      type: 'purchase_order_completed',
      recipientCompanyId: receivingAdmin.company_id,
    })
  })
})

describe('POST /api/purchase-orders/[id]/cancel', () => {
  it('notifies recipient when cancelling sent purchase order', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingAdmin)
    supabaseMock.setResults([
      { data: { ...draftOrder, status: 'sent' }, error: null },
      { data: { ...draftOrder, status: 'cancelled' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/cancel/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/cancel`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(200)
    expect(notifyPurchaseOrderStatusChangeMock).toHaveBeenCalledTimes(1)
    expect(postPurchaseOrderSystemMessageMock).toHaveBeenCalledWith({
      purchaseOrder: expect.objectContaining({ id: draftOrder.id, status: 'cancelled' }),
      actorUserId: orderingAdmin.user_id,
      eventType: 'cancelled',
    })
  })

  it('does not notify when cancelling draft purchase order', async () => {
    mockGetCurrentUser.mockResolvedValue(orderingAdmin)
    supabaseMock.setResults([
      { data: draftOrder, error: null },
      { data: { ...draftOrder, status: 'cancelled' }, error: null },
    ])

    const { POST } = await import('@/app/api/purchase-orders/[id]/cancel/route')
    const response = await POST(
      postRequest(`http://localhost/api/purchase-orders/${draftOrder.id}/cancel`),
      { params: Promise.resolve({ id: draftOrder.id }) }
    )

    expect(response.status).toBe(200)
    expect(notifyPurchaseOrderStatusChangeMock).not.toHaveBeenCalled()
    expect(postPurchaseOrderSystemMessageMock).toHaveBeenCalledWith({
      purchaseOrder: expect.objectContaining({ id: draftOrder.id, status: 'cancelled' }),
      actorUserId: orderingAdmin.user_id,
      eventType: 'cancelled',
    })
  })
})
