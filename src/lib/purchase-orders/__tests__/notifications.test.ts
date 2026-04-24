/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const insertMock = vi.fn()
const selectMock = vi.fn()
const eqMock = vi.fn()
const fromMock = vi.fn()

function createChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {}
  chain.select = (...args: unknown[]) => {
    selectMock(...args)
    return chain
  }
  chain.insert = (...args: unknown[]) => {
    insertMock(...args)
    return chain
  }
  chain.eq = (...args: unknown[]) => {
    eqMock(...args)
    return chain
  }
  chain.then = (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject)
  return chain
}

let results: { data: unknown; error: unknown }[] = []
let resultIndex = 0

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: fromMock.mockImplementation(() => createChain(results[resultIndex++] ?? { data: null, error: null })),
  }),
}))

vi.mock('@/lib/id', () => ({
  generatePrefixedId: vi.fn(() => 'ntf_TEST000000000000000001'),
  ID_PREFIXES: { notification: 'ntf' },
}))

const sendLineNotificationMock = vi.fn()
vi.mock('@/lib/notifications/line-messaging', () => ({
  sendLineNotification: (...args: unknown[]) => sendLineNotificationMock(...args),
}))

const purchaseOrder = {
  id: 'po_TEST000000000000000001',
  ordering_company_id: 'cmp_TEST000000000000000001',
  receiving_company_id: 'cmp_TEST000000000000000002',
  title: '3月度 発注書',
}

const { notifyPurchaseOrderStatusChange } = await import('@/lib/purchase-orders/notifications')

describe('notifyPurchaseOrderStatusChange', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    results = []
    resultIndex = 0
    sendLineNotificationMock.mockResolvedValue(undefined)
  })

  it('creates app notifications and LINE notifications for sent status', async () => {
    results = [
      {
        data: [{ id: 'usr_TEST000000000000000001' }, { id: 'usr_TEST000000000000000002' }],
        error: null,
      },
      { data: null, error: null },
    ]

    await notifyPurchaseOrderStatusChange({
      purchaseOrder,
      type: 'purchase_order_sent',
      recipientCompanyId: purchaseOrder.receiving_company_id,
      actorCompanyName: '発注会社',
    })

    expect(fromMock).toHaveBeenCalledWith('users')
    expect(fromMock).toHaveBeenCalledWith('notifications')
    expect(insertMock).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          user_id: 'usr_TEST000000000000000001',
          type: 'purchase_order_sent',
          title: '発注書が送付されました',
          body: '発注会社から発注書が届きました: 3月度 発注書',
          reference_id: 'po_TEST000000000000000001',
          is_read: false,
        }),
      ])
    )
    expect(sendLineNotificationMock).toHaveBeenCalledTimes(2)
  })

  it('includes rejection reason in rejected notifications', async () => {
    results = [
      { data: [{ id: 'usr_TEST000000000000000001' }], error: null },
      { data: null, error: null },
    ]

    await notifyPurchaseOrderStatusChange({
      purchaseOrder,
      type: 'purchase_order_rejected',
      recipientCompanyId: purchaseOrder.ordering_company_id,
      reason: '単価を修正してください',
    })

    expect(insertMock).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          body: '発注書が差し戻されました: 3月度 発注書（理由: 単価を修正してください）',
        }),
      ])
    )
  })

  it('logs and continues when notification insert or LINE send fails', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    results = [
      { data: [{ id: 'usr_TEST000000000000000001' }], error: null },
      { data: null, error: { message: 'insert failed' } },
    ]
    sendLineNotificationMock.mockRejectedValueOnce(new Error('line failed'))

    await expect(
      notifyPurchaseOrderStatusChange({
        purchaseOrder,
        type: 'purchase_order_cancelled',
        recipientCompanyId: purchaseOrder.receiving_company_id,
      })
    ).resolves.toBeUndefined()

    expect(consoleSpy).toHaveBeenCalled()
    consoleSpy.mockRestore()
  })

  it('creates completed notifications', async () => {
    results = [
      { data: [{ id: 'usr_TEST000000000000000001' }], error: null },
      { data: null, error: null },
    ]

    await notifyPurchaseOrderStatusChange({
      purchaseOrder,
      type: 'purchase_order_completed',
      recipientCompanyId: purchaseOrder.receiving_company_id,
    })

    expect(insertMock).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'purchase_order_completed',
          title: '発注書が完了しました',
          body: '発注書が完了しました: 3月度 発注書',
        }),
      ]),
    )
  })
})
