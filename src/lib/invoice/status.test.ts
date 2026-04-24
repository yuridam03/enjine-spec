import { describe, expect, it } from 'vitest'
import {
  validateInvoiceIssue,
  validateInvoiceCancellation,
  validateInvoicePaymentConfirmation,
  sumPaymentAmounts,
} from '@/lib/invoice/status'

describe('validateInvoiceIssue', () => {
  it('allows issuing a draft invoice with items and registration number', () => {
    expect(
      validateInvoiceIssue({
        status: 'draft',
        itemCount: 1,
        invoiceRegistrationNumber: 'T1234567890123',
      })
    ).toEqual({ ok: true })
  })

  it('rejects non-draft invoices', () => {
    expect(
      validateInvoiceIssue({
        status: 'issued',
        itemCount: 1,
        invoiceRegistrationNumber: 'T1234567890123',
      })
    ).toEqual({ ok: false, error: 'Only draft invoices can be issued' })
  })

  it('rejects invoices without items', () => {
    expect(
      validateInvoiceIssue({
        status: 'draft',
        itemCount: 0,
        invoiceRegistrationNumber: 'T1234567890123',
      })
    ).toEqual({ ok: false, error: 'Invoice must have at least one item before issuing' })
  })

  it('rejects invoices when issuer registration number is missing', () => {
    expect(
      validateInvoiceIssue({
        status: 'draft',
        itemCount: 1,
        invoiceRegistrationNumber: null,
      })
    ).toEqual({
      ok: false,
      error: 'Invoice registration number is required before issuing',
    })
  })
})

describe('validateInvoiceCancellation', () => {
  it('allows cancelling an issued invoice without payments', () => {
    expect(
      validateInvoiceCancellation({
        status: 'issued',
        paymentCount: 0,
      })
    ).toEqual({ ok: true })
  })

  it('rejects cancellation when payments exist', () => {
    expect(
      validateInvoiceCancellation({
        status: 'issued',
        paymentCount: 1,
      })
    ).toEqual({ ok: false, error: 'Cannot cancel an invoice with payment records' })
  })
})

describe('validateInvoicePaymentConfirmation', () => {
  it('allows confirmation when paid amount reaches total', () => {
    expect(
      validateInvoicePaymentConfirmation({
        status: 'issued',
        totalAmount: 110000,
        paidAmount: 110000,
      })
    ).toEqual({ ok: true })
  })

  it('rejects insufficient payments', () => {
    expect(
      validateInvoicePaymentConfirmation({
        status: 'issued',
        totalAmount: 110000,
        paidAmount: 100000,
      })
    ).toEqual({ ok: false, error: 'Total payments must be at least the invoice total amount' })
  })
})

describe('sumPaymentAmounts', () => {
  it('sums multiple payment records', () => {
    expect(
      sumPaymentAmounts([{ amount: 10000 }, { amount: 25000 }, { amount: 5000 }])
    ).toBe(40000)
  })
})
