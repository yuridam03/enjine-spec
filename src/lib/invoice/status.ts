import type { InvoiceStatus, PaymentMethod } from '@/types/domain'

type ValidationOk = { ok: true }
type ValidationError = { ok: false; error: string }

export interface InvoiceIssueValidationInput {
  status: InvoiceStatus
  itemCount: number
  invoiceRegistrationNumber: string | null
}

export interface InvoiceCancellationValidationInput {
  status: InvoiceStatus
  paymentCount: number
}

export interface InvoicePaymentConfirmationValidationInput {
  status: InvoiceStatus
  totalAmount: number
  paidAmount: number
}

export interface PaymentRecordLike {
  amount: number
}

export interface InvoicePaymentInput {
  amount: number
  paymentDate: string
  paymentMethod?: PaymentMethod
  notes?: string | null
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

function isValidDate(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateInvoiceIssue(
  input: InvoiceIssueValidationInput
): ValidationOk | ValidationError {
  if (input.status !== 'draft') {
    return { ok: false, error: 'Only draft invoices can be issued' }
  }
  if (input.itemCount < 1) {
    return { ok: false, error: 'Invoice must have at least one item before issuing' }
  }
  if (!input.invoiceRegistrationNumber) {
    return { ok: false, error: 'Invoice registration number is required before issuing' }
  }
  return { ok: true }
}

export function validateInvoiceCancellation(
  input: InvoiceCancellationValidationInput
): ValidationOk | ValidationError {
  if (input.status !== 'issued') {
    return { ok: false, error: 'Only issued invoices can be cancelled' }
  }
  if (input.paymentCount > 0) {
    return { ok: false, error: 'Cannot cancel an invoice with payment records' }
  }
  return { ok: true }
}

export function validateInvoicePaymentConfirmation(
  input: InvoicePaymentConfirmationValidationInput
): ValidationOk | ValidationError {
  if (input.status !== 'issued') {
    return { ok: false, error: 'Only issued invoices can confirm payment' }
  }
  if (input.paidAmount < input.totalAmount) {
    return { ok: false, error: 'Total payments must be at least the invoice total amount' }
  }
  return { ok: true }
}

export function sumPaymentAmounts(records: PaymentRecordLike[]): number {
  return records.reduce((sum, record) => sum + record.amount, 0)
}

export function validateInvoicePaymentInput(body: unknown): InvoicePaymentInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const record = body as Record<string, unknown>
  if (
    typeof record.amount !== 'number' ||
    !Number.isInteger(record.amount) ||
    record.amount <= 0
  ) {
    return { error: 'amount must be an integer greater than 0' }
  }

  if (typeof record.paymentDate !== 'string' || !isValidDate(record.paymentDate)) {
    return { error: 'paymentDate must be a valid date in YYYY-MM-DD format' }
  }

  const paymentMethod = record.paymentMethod ?? 'bank_transfer'
  if (
    paymentMethod !== 'bank_transfer' &&
    paymentMethod !== 'cash' &&
    paymentMethod !== 'other'
  ) {
    return { error: 'paymentMethod must be one of: bank_transfer, cash, other' }
  }

  if (record.notes !== undefined && record.notes !== null && typeof record.notes !== 'string') {
    return { error: 'notes must be a string' }
  }

  const notes = typeof record.notes === 'string' ? record.notes.trim() : record.notes
  if (typeof notes === 'string' && notes.length > 1000) {
    return { error: 'notes must be 1000 characters or less' }
  }

  return {
    amount: record.amount,
    paymentDate: record.paymentDate,
    paymentMethod,
    notes: notes === '' ? null : (notes ?? null),
  }
}
