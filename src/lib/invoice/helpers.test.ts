import { describe, expect, it } from 'vitest'
import {
  invoiceItemRowToResponse,
  invoiceRowToResponse,
  paymentRecordRowToResponse,
  validateInvoiceInput,
} from '@/lib/invoice/helpers'

describe('invoiceRowToResponse', () => {
  it('maps invoice row to camelCase response', () => {
    const response = invoiceRowToResponse({
      id: 'inv_TEST000000000000000001',
      company_id: 'cmp_TEST000000000000000001',
      client_company_id: 'cmp_TEST000000000000000002',
      client_name: '取引先',
      client_address: '東京都',
      project_id: 'prj_TEST000000000000000001',
      order_id: null,
      invoice_number: 'INV-00001',
      issue_date: '2026-03-19',
      due_date: '2026-03-31',
      status: 'draft',
      subtotal_amount: 1000,
      tax_amount_8: 0,
      tax_amount_10: 100,
      total_amount: 1100,
      notes: '備考',
      pdf_url: null,
      issuer_name: null,
      issuer_address: null,
      issuer_registration_number: null,
      client_name_snapshot: null,
      client_address_snapshot: null,
      issued_at: null,
      payment_confirmed_at: null,
      created_by_user_id: 'usr_TEST000000000000000001',
      created_at: '2026-03-19T00:00:00Z',
      updated_at: '2026-03-19T00:00:00Z',
    })

    expect(response.invoiceNumber).toBe('INV-00001')
    expect(response.taxAmount10).toBe(100)
    expect(response.createdByUserId).toBe('usr_TEST000000000000000001')
  })
})

describe('invoiceItemRowToResponse', () => {
  it('maps invoice item row to camelCase response', () => {
    const response = invoiceItemRowToResponse({
      id: 'invitm_TEST000000000000001',
      invoice_id: 'inv_TEST000000000000000001',
      description: '足場工事',
      quantity: 1.5,
      unit: '式',
      unit_price: 50000,
      tax_rate: 10,
      amount: 75000,
      sort_order: 0,
      created_at: '2026-03-19T00:00:00Z',
    })

    expect(response.invoiceId).toBe('inv_TEST000000000000000001')
    expect(response.unitPrice).toBe(50000)
  })
})

describe('paymentRecordRowToResponse', () => {
  it('maps payment record row to camelCase response', () => {
    const response = paymentRecordRowToResponse({
      id: 'pymnt_TEST00000000000001',
      invoice_id: 'inv_TEST000000000000000001',
      amount: 100000,
      payment_date: '2026-03-31',
      payment_method: 'bank_transfer',
      notes: '着金',
      recorded_by_user_id: 'usr_TEST000000000000000001',
      created_at: '2026-03-31T00:00:00Z',
    })

    expect(response.paymentDate).toBe('2026-03-31')
    expect(response.paymentMethod).toBe('bank_transfer')
  })
})

describe('validateInvoiceInput', () => {
  it('accepts valid create input', () => {
    const result = validateInvoiceInput({
      clientCompanyId: 'cmp_TEST000000000000000002',
      clientName: '取引先株式会社',
      clientAddress: '東京都港区1-1-1',
      projectId: 'prj_TEST000000000000000001',
      orderId: 'ORD-001',
      issueDate: '2026-03-19',
      dueDate: '2026-03-31',
      notes: '備考',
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
  })

  it('rejects empty items on create', () => {
    expect(
      validateInvoiceInput({
        clientName: '取引先',
        issueDate: '2026-03-19',
        items: [],
      })
    ).toEqual({ error: 'items must contain at least one item' })
  })

  it('rejects invalid client company id', () => {
    expect(
      validateInvoiceInput({
        clientCompanyId: 'bad-id',
        clientName: '取引先',
        issueDate: '2026-03-19',
        items: [{ description: '工事', quantity: 1, unit: '式', unitPrice: 1000, taxRate: 10 }],
      })
    ).toEqual({ error: 'clientCompanyId must be a valid company ID' })
  })

  it('rejects invalid dates', () => {
    expect(
      validateInvoiceInput({
        clientName: '取引先',
        issueDate: '2026-03-32',
        items: [{ description: '工事', quantity: 1, unit: '式', unitPrice: 1000, taxRate: 10 }],
      })
    ).toEqual({ error: 'issueDate is not a valid date' })
  })

  it('supports partial validation for patch', () => {
    const result = validateInvoiceInput(
      {
        notes: '更新備考',
        items: [{ description: '更新工事', quantity: 2, unit: '人工', unitPrice: 30000, taxRate: 8 }],
      },
      true
    )

    expect('error' in result).toBe(false)
  })

  it('rejects quantity with more than two decimals', () => {
    expect(
      validateInvoiceInput({
        clientName: '取引先',
        issueDate: '2026-03-19',
        items: [{ description: '工事', quantity: 1.234, unit: '式', unitPrice: 1000, taxRate: 10 }],
      })
    ).toEqual({ error: 'items[0].quantity must have at most 2 decimal places' })
  })
})
