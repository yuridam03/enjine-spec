import { describe, expect, it } from 'vitest'
import {
  purchaseOrderItemRowToResponse,
  purchaseOrderRowToResponse,
  validatePurchaseOrderInput,
} from '@/lib/purchase-orders/helpers'

describe('purchaseOrderRowToResponse', () => {
  it('maps snake_case row to camelCase response', () => {
    const response = purchaseOrderRowToResponse({
      id: 'po_TEST000000000000000001',
      order_number: 'PO-202603-00001',
      application_id: 'apl_TEST000000000000000001',
      project_id: 'prj_TEST000000000000000001',
      ordering_company_id: 'cmp_TEST000000000000000001',
      receiving_company_id: 'cmp_TEST000000000000000002',
      created_by_user_id: 'usr_TEST000000000000000001',
      title: '発注書',
      description: '説明',
      work_location: '東京都',
      work_period_start: '2026-03-18',
      work_period_end: '2026-03-31',
      payment_terms: '月末締め翌月末払い',
      payment_information: '振込先: テスト銀行',
      delivery_conditions: '持込',
      special_conditions: '特記事項',
      subtotal_amount: 1000,
      tax_amount: 100,
      total_amount: 1100,
      status: 'draft',
      sent_at: null,
      approved_at: null,
      approved_by_user_id: null,
      rejection_reason: null,
      pdf_url: null,
      created_at: '2026-03-18T00:00:00Z',
      updated_at: '2026-03-18T00:00:00Z',
    })

    expect(response.orderNumber).toBe('PO-202603-00001')
    expect(response.orderingCompanyId).toBe('cmp_TEST000000000000000001')
    expect(response.workPeriodStart).toBe('2026-03-18')
    expect(response.paymentInformation).toBe('振込先: テスト銀行')
  })
})

describe('purchaseOrderItemRowToResponse', () => {
  it('maps purchase order item row to response', () => {
    const response = purchaseOrderItemRowToResponse({
      id: 'poi_TEST000000000000000001',
      purchase_order_id: 'po_TEST000000000000000001',
      description: '足場工事',
      quantity: 2,
      unit: '式',
      unit_price: 100000,
      tax_rate: 10,
      amount: 200000,
      sort_order: 0,
      created_at: '2026-03-18T00:00:00Z',
      updated_at: '2026-03-18T00:00:00Z',
    })

    expect(response.purchaseOrderId).toBe('po_TEST000000000000000001')
    expect(response.unitPrice).toBe(100000)
    expect(response.taxRate).toBe(10)
  })
})

describe('validatePurchaseOrderInput', () => {
  it('accepts valid create input', () => {
    const result = validatePurchaseOrderInput({
      applicationId: 'apl_TEST000000000000000001',
      title: '発注書タイトル',
      description: '説明',
      workLocation: '東京都',
      workPeriodStart: '2026-03-18',
      workPeriodEnd: '2026-03-31',
      paymentTerms: '月末締め翌月末払い',
      paymentInformation: '振込先: テスト銀行',
      deliveryConditions: '持込',
      specialConditions: '特になし',
      items: [
        {
          description: '足場工事',
          quantity: 1.5,
          unit: '式',
          unitPrice: 100000,
          taxRate: 10,
        },
      ],
    })

    expect('error' in result).toBe(false)
    if ('error' in result) return
    expect(result.items).toHaveLength(1)
    expect(result.items![0].quantity).toBe(1.5)
    expect(result.paymentInformation).toBe('振込先: テスト銀行')
  })

  it('rejects missing title', () => {
    expect(
      validatePurchaseOrderInput({
        applicationId: 'apl_TEST000000000000000001',
        items: [],
      })
    ).toEqual({ error: 'title is required' })
  })

  it('rejects invalid application id', () => {
    expect(
      validatePurchaseOrderInput({
        applicationId: 'bad-id',
        title: '発注書',
        items: [],
      })
    ).toEqual({ error: 'applicationId must be a valid application ID' })
  })

  it('rejects invalid items', () => {
    expect(
      validatePurchaseOrderInput({
        applicationId: 'apl_TEST000000000000000001',
        title: '発注書',
        items: [
          {
            description: '',
            quantity: 0,
            unit: '',
            unitPrice: -1,
            taxRate: 5,
          },
        ],
      })
    ).toEqual({ error: 'items[0].description is required' })
  })

  it('rejects invalid work period ordering', () => {
    expect(
      validatePurchaseOrderInput({
        applicationId: 'apl_TEST000000000000000001',
        title: '発注書',
        workPeriodStart: '2026-04-01',
        workPeriodEnd: '2026-03-31',
        items: [],
      })
    ).toEqual({ error: 'workPeriodEnd must be on or after workPeriodStart' })
  })

  it('supports partial validation for updates', () => {
    const result = validatePurchaseOrderInput(
      {
        title: '更新後タイトル',
        items: [
          {
            description: '更新明細',
            quantity: 2,
            unit: '人工',
            unitPrice: 30000,
            taxRate: 8,
          },
        ],
      },
      true
    )

    expect('error' in result).toBe(false)
  })

  it('rejects quantity with more than two decimal places', () => {
    expect(
      validatePurchaseOrderInput({
        applicationId: 'apl_TEST000000000000000001',
        title: '発注書',
        items: [
          {
            description: '細かすぎる数量',
            quantity: 1.234,
            unit: '式',
            unitPrice: 1000,
            taxRate: 10,
          },
        ],
      })
    ).toEqual({ error: 'items[0].quantity must have at most 2 decimal places' })
  })
})
