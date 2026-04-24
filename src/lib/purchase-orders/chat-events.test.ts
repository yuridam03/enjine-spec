/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

function createSupabaseMock() {
  let results: { data: unknown; error: unknown }[] = []
  let resultIndex = 0

  function nextResult() {
    const result = results[resultIndex] ?? { data: null, error: null }
    resultIndex += 1
    return result
  }

  const insertSpy = vi.fn()

  function buildChain() {
    const chain: Record<string, unknown> = {}
    chain.select = vi.fn(() => chain)
    chain.eq = vi.fn(() => chain)
    chain.insert = vi.fn((payload: unknown) => {
      insertSpy(payload)
      return Promise.resolve(nextResult())
    })
    chain.then = (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
      Promise.resolve(nextResult()).then(resolve, reject)
    return chain
  }

  return {
    from: vi.fn(() => buildChain()),
    insertSpy,
    setResults(next: { data: unknown; error: unknown }[]) {
      results = next
      resultIndex = 0
    },
    reset() {
      results = []
      resultIndex = 0
      insertSpy.mockClear()
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
  }),
}))

const purchaseOrder = {
  id: 'po_TEST000000000000000001',
  order_number: 'PO-202604-00001',
  application_id: 'apl_TEST000000000000000001',
  project_id: 'prj_TEST000000000000000001',
  ordering_company_id: 'cmp_TEST000000000000000001',
  receiving_company_id: 'cmp_TEST000000000000000002',
  created_by_user_id: 'usr_TEST000000000000000001',
  title: '発注書',
  description: null,
  work_location: null,
  work_period_start: null,
  work_period_end: null,
  payment_information: null,
  payment_terms: null,
  delivery_conditions: null,
  special_conditions: null,
  subtotal_amount: 100000,
  tax_amount: 10000,
  total_amount: 110000,
  status: 'sent',
  sent_at: null,
  approved_at: null,
  approved_by_user_id: null,
  rejection_reason: null,
  pdf_url: null,
  created_at: '2026-04-08T00:00:00.000Z',
  updated_at: '2026-04-08T00:00:00.000Z',
}

describe('postPurchaseOrderSystemMessage', () => {
  beforeEach(() => {
    supabaseMock.reset()
  })

  it('inserts a system message into the matched chat room', async () => {
    supabaseMock.setResults([
      {
        data: [
          {
            id: 'chrm_TEST000000000000000001',
            company_ids: [
              purchaseOrder.ordering_company_id,
              purchaseOrder.receiving_company_id,
            ],
          },
        ],
        error: null,
      },
      { data: null, error: null },
    ])

    const { postPurchaseOrderSystemMessage } = await import('./chat-events')
    const result = await postPurchaseOrderSystemMessage({
      purchaseOrder,
      actorUserId: 'usr_TEST000000000000000001',
      eventType: 'approved',
    })

    expect(result).toEqual({
      posted: true,
      chatRoomId: 'chrm_TEST000000000000000001',
      content: '発注書 PO-202604-00001 が承認されました',
    })
    expect(supabaseMock.insertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        chat_room_id: 'chrm_TEST000000000000000001',
        sender_user_id: 'usr_TEST000000000000000001',
        message_kind: 'system',
        content: '発注書 PO-202604-00001 が承認されました',
        attachment_urls: [],
      })
    )
  })

  it('adds a purchase-order download link when the PDF exists', async () => {
    supabaseMock.setResults([
      {
        data: [
          {
            id: 'chrm_TEST000000000000000001',
            company_ids: [
              purchaseOrder.ordering_company_id,
              purchaseOrder.receiving_company_id,
            ],
          },
        ],
        error: null,
      },
      { data: null, error: null },
    ])

    const { postPurchaseOrderSystemMessage } = await import('./chat-events')
    await postPurchaseOrderSystemMessage({
      purchaseOrder: {
        ...purchaseOrder,
        pdf_url: 'purchase-order-pdfs/cmp_TEST000000000000000001/po_TEST000000000000000001.pdf',
      },
      actorUserId: 'usr_TEST000000000000000001',
      eventType: 'sent',
    })

    expect(supabaseMock.insertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        attachment_urls: ['/purchase-orders/po_TEST000000000000000001/download'],
      })
    )
  })

  it('skips posting when no matching chat room exists', async () => {
    supabaseMock.setResults([
      {
        data: [
          {
            id: 'chrm_TEST000000000000000099',
            company_ids: ['cmp_OTHER000000000000000001'],
          },
        ],
        error: null,
      },
    ])

    const { postPurchaseOrderSystemMessage } = await import('./chat-events')
    const result = await postPurchaseOrderSystemMessage({
      purchaseOrder,
      actorUserId: 'usr_TEST000000000000000001',
      eventType: 'sent',
    })

    expect(result).toEqual({
      posted: false,
      reason: 'chat_room_not_found',
    })
    expect(supabaseMock.insertSpy).not.toHaveBeenCalled()
  })

  it('truncates rejection reason to 120 characters', async () => {
    supabaseMock.setResults([
      {
        data: [
          {
            id: 'chrm_TEST000000000000000001',
            company_ids: [
              purchaseOrder.ordering_company_id,
              purchaseOrder.receiving_company_id,
            ],
          },
        ],
        error: null,
      },
      { data: null, error: null },
    ])

    const { postPurchaseOrderSystemMessage } = await import('./chat-events')
    await postPurchaseOrderSystemMessage({
      purchaseOrder,
      actorUserId: 'usr_TEST000000000000000001',
      eventType: 'rejected',
      rejectionReason: 'あ'.repeat(121),
    })

    expect(supabaseMock.insertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        content: `発注書 PO-202604-00001 が差し戻されました（理由: ${'あ'.repeat(120)}…）`,
      })
    )
  })
})
