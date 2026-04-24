import { isValidPrefixedId } from '@/lib/id'
import type { Database } from '@/types/database'

type InvoiceRow = Database['public']['Tables']['invoices']['Row']
type InvoiceItemRow = Database['public']['Tables']['invoice_items']['Row']
type PaymentRecordRow = Database['public']['Tables']['payment_records']['Row']

export interface InvoiceItemInput {
  description: string
  quantity: number
  unit: string
  unitPrice: number
  taxRate: 8 | 10
}

export interface InvoiceInput {
  clientCompanyId?: string | null
  clientName?: string
  clientAddress?: string | null
  projectId?: string | null
  orderId?: string | null
  issueDate?: string
  dueDate?: string | null
  notes?: string | null
  items?: InvoiceItemInput[]
}

export interface InvoiceResponse {
  id: string
  companyId: string
  clientCompanyId: string | null
  clientName: string
  clientAddress: string | null
  projectId: string | null
  orderId: string | null
  invoiceNumber: string
  issueDate: string
  dueDate: string | null
  status: string
  subtotalAmount: number
  taxAmount8: number
  taxAmount10: number
  totalAmount: number
  notes: string | null
  pdfUrl: string | null
  issuerName: string | null
  issuerAddress: string | null
  issuerRegistrationNumber: string | null
  clientNameSnapshot: string | null
  clientAddressSnapshot: string | null
  issuedAt: string | null
  paymentConfirmedAt: string | null
  createdByUserId: string
  createdAt: string
  updatedAt: string
}

export interface InvoiceItemResponse {
  id: string
  invoiceId: string
  description: string
  quantity: number
  unit: string | null
  unitPrice: number
  taxRate: number
  amount: number
  sortOrder: number
  createdAt: string
}

export interface PaymentRecordResponse {
  id: string
  invoiceId: string
  amount: number
  paymentDate: string
  paymentMethod: string
  notes: string | null
  recordedByUserId: string
  createdAt: string
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

function isErrorResult<T>(value: T | { error: string }): value is { error: string } {
  return typeof value === 'object' && value !== null && 'error' in value
}

function trimOptionalString(value: unknown, fieldName: string, maxLength: number) {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') return { error: `${fieldName} must be a string` }
  const trimmed = value.trim()
  if (trimmed.length > maxLength) {
    return { error: `${fieldName} must be ${maxLength} characters or less` }
  }
  return trimmed.length === 0 ? null : trimmed
}

function validateRequiredString(value: unknown, fieldName: string, maxLength: number) {
  if (typeof value !== 'string') return { error: `${fieldName} is required` }
  const trimmed = value.trim()
  if (trimmed.length === 0) return { error: `${fieldName} is required` }
  if (trimmed.length > maxLength) {
    return { error: `${fieldName} must be ${maxLength} characters or less` }
  }
  return trimmed
}

function validateDate(value: unknown, fieldName: string) {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) {
    return { error: `${fieldName} must be in YYYY-MM-DD format` }
  }
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return { error: `${fieldName} is not a valid date` }
  }
  return value
}

function validateItems(value: unknown, partial: boolean) {
  if (value === undefined) {
    return partial ? undefined : { error: 'items must contain at least one item' }
  }
  if (!Array.isArray(value)) return { error: 'items must be an array' }
  if (value.length === 0) return { error: 'items must contain at least one item' }

  const items: InvoiceItemInput[] = []
  for (const [index, item] of value.entries()) {
    if (!item || typeof item !== 'object') {
      return { error: `items[${index}] must be an object` }
    }

    const record = item as Record<string, unknown>
    const description = validateRequiredString(record.description, `items[${index}].description`, 500)
    if (isErrorResult(description)) return description

    if (typeof record.quantity !== 'number' || !Number.isFinite(record.quantity) || record.quantity <= 0) {
      return { error: `items[${index}].quantity must be a positive number` }
    }
    const scaledQuantity = Math.round(record.quantity * 100)
    if (Math.abs(record.quantity * 100 - scaledQuantity) > 1e-9) {
      return { error: `items[${index}].quantity must have at most 2 decimal places` }
    }

    const unit = validateRequiredString(record.unit, `items[${index}].unit`, 50)
    if (isErrorResult(unit)) return unit

    if (typeof record.unitPrice !== 'number' || !Number.isInteger(record.unitPrice) || record.unitPrice < 0) {
      return { error: `items[${index}].unitPrice must be an integer >= 0` }
    }

    if (record.taxRate !== 8 && record.taxRate !== 10) {
      return { error: `items[${index}].taxRate must be either 8 or 10` }
    }

    items.push({
      description,
      quantity: scaledQuantity / 100,
      unit,
      unitPrice: record.unitPrice,
      taxRate: record.taxRate,
    })
  }

  return items
}

export function isValidInvoiceId(id: string): boolean {
  return isValidPrefixedId(id, 'inv')
}

export function invoiceRowToResponse(row: InvoiceRow): InvoiceResponse {
  return {
    id: row.id,
    companyId: row.company_id,
    clientCompanyId: row.client_company_id,
    clientName: row.client_name,
    clientAddress: row.client_address,
    projectId: row.project_id,
    orderId: row.order_id,
    invoiceNumber: row.invoice_number,
    issueDate: row.issue_date,
    dueDate: row.due_date,
    status: row.status,
    subtotalAmount: row.subtotal_amount,
    taxAmount8: row.tax_amount_8,
    taxAmount10: row.tax_amount_10,
    totalAmount: row.total_amount,
    notes: row.notes,
    pdfUrl: row.pdf_url,
    issuerName: row.issuer_name,
    issuerAddress: row.issuer_address,
    issuerRegistrationNumber: row.issuer_registration_number,
    clientNameSnapshot: row.client_name_snapshot,
    clientAddressSnapshot: row.client_address_snapshot,
    issuedAt: row.issued_at,
    paymentConfirmedAt: row.payment_confirmed_at,
    createdByUserId: row.created_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function invoiceItemRowToResponse(row: InvoiceItemRow): InvoiceItemResponse {
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    description: row.description,
    quantity: row.quantity,
    unit: row.unit,
    unitPrice: row.unit_price,
    taxRate: row.tax_rate,
    amount: row.amount,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  }
}

export function paymentRecordRowToResponse(row: PaymentRecordRow): PaymentRecordResponse {
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    amount: row.amount,
    paymentDate: row.payment_date,
    paymentMethod: row.payment_method,
    notes: row.notes,
    recordedByUserId: row.recorded_by_user_id,
    createdAt: row.created_at,
  }
}

export function validateInvoiceInput(
  body: unknown,
  partial: boolean = false
): InvoiceInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const record = body as Record<string, unknown>
  const result: InvoiceInput = {}

  if (!partial || record.clientName !== undefined) {
    const clientName = validateRequiredString(record.clientName, 'clientName', 200)
    if (isErrorResult(clientName)) return clientName
    result.clientName = clientName
  }

  const clientCompanyId = trimOptionalString(record.clientCompanyId, 'clientCompanyId', 64)
  if (isErrorResult(clientCompanyId)) return clientCompanyId
  if (clientCompanyId !== undefined) {
    if (clientCompanyId !== null && !isValidPrefixedId(clientCompanyId, 'cmp')) {
      return { error: 'clientCompanyId must be a valid company ID' }
    }
    result.clientCompanyId = clientCompanyId
  }

  const clientAddress = trimOptionalString(record.clientAddress, 'clientAddress', 500)
  if (isErrorResult(clientAddress)) return clientAddress
  if (clientAddress !== undefined) result.clientAddress = clientAddress

  const projectId = trimOptionalString(record.projectId, 'projectId', 64)
  if (isErrorResult(projectId)) return projectId
  if (projectId !== undefined) {
    if (projectId !== null && !isValidPrefixedId(projectId, 'prj')) {
      return { error: 'projectId must be a valid project ID' }
    }
    result.projectId = projectId
  }

  const orderId = trimOptionalString(record.orderId, 'orderId', 100)
  if (isErrorResult(orderId)) return orderId
  if (orderId !== undefined) result.orderId = orderId

  if (!partial || record.issueDate !== undefined) {
    const issueDate = validateDate(record.issueDate, 'issueDate')
    if (isErrorResult(issueDate)) return issueDate
    if (issueDate === undefined || issueDate === null) return { error: 'issueDate is required' }
    result.issueDate = issueDate
  }

  const dueDate = validateDate(record.dueDate, 'dueDate')
  if (isErrorResult(dueDate)) return dueDate
  if (dueDate !== undefined) result.dueDate = dueDate

  if (result.issueDate && result.dueDate && result.dueDate < result.issueDate) {
    return { error: 'dueDate must be on or after issueDate' }
  }

  const notes = trimOptionalString(record.notes, 'notes', 5000)
  if (isErrorResult(notes)) return notes
  if (notes !== undefined) result.notes = notes

  const items = validateItems(record.items, partial)
  if (isErrorResult(items)) return items
  if (items !== undefined) result.items = items

  return result
}
