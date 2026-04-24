import { isValidPrefixedId } from '@/lib/id'
import type { Database } from '@/types/database'

type PurchaseOrderRow = Database['public']['Tables']['purchase_orders']['Row']
type PurchaseOrderItemRow = Database['public']['Tables']['purchase_order_items']['Row']

export interface PurchaseOrderItemInput {
  description: string
  quantity: number
  unit: string
  unitPrice: number
  taxRate: number
}

export interface PurchaseOrderInput {
  applicationId?: string
  title?: string
  description?: string | null
  workLocation?: string | null
  workPeriodStart?: string | null
  workPeriodEnd?: string | null
  paymentTerms?: string | null
  paymentInformation?: string | null
  deliveryConditions?: string | null
  specialConditions?: string | null
  items?: PurchaseOrderItemInput[]
}

export interface PurchaseOrderResponse {
  id: string
  orderNumber: string
  applicationId: string
  projectId: string
  orderingCompanyId: string
  receivingCompanyId: string
  createdByUserId: string
  title: string
  description: string | null
  workLocation: string | null
  workPeriodStart: string | null
  workPeriodEnd: string | null
  paymentTerms: string | null
  paymentInformation: string | null
  deliveryConditions: string | null
  specialConditions: string | null
  subtotalAmount: number
  taxAmount: number
  totalAmount: number
  status: string
  sentAt: string | null
  approvedAt: string | null
  approvedByUserId: string | null
  rejectionReason: string | null
  pdfUrl: string | null
  createdAt: string
  updatedAt: string
}

export interface PurchaseOrderItemResponse {
  id: string
  purchaseOrderId: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
  taxRate: number
  amount: number
  sortOrder: number
  createdAt: string
  updatedAt: string
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/
const PURCHASE_ORDER_ID_REGEX = /^po_[A-Za-z0-9]{22}$/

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

function validateItems(value: unknown, allowOmitted: boolean) {
  if (value === undefined) {
    return allowOmitted ? undefined : []
  }
  if (!Array.isArray(value)) {
    return { error: 'items must be an array' }
  }

  const items: PurchaseOrderItemInput[] = []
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

function isErrorResult<T>(value: T | { error: string }): value is { error: string } {
  return typeof value === 'object' && value !== null && 'error' in value
}

export function isValidPurchaseOrderId(id: string): boolean {
  return PURCHASE_ORDER_ID_REGEX.test(id)
}

export function purchaseOrderRowToResponse(row: PurchaseOrderRow): PurchaseOrderResponse {
  return {
    id: row.id,
    orderNumber: row.order_number,
    applicationId: row.application_id,
    projectId: row.project_id,
    orderingCompanyId: row.ordering_company_id,
    receivingCompanyId: row.receiving_company_id,
    createdByUserId: row.created_by_user_id,
    title: row.title,
    description: row.description,
    workLocation: row.work_location,
    workPeriodStart: row.work_period_start,
    workPeriodEnd: row.work_period_end,
    paymentTerms: row.payment_terms,
    paymentInformation: row.payment_information,
    deliveryConditions: row.delivery_conditions,
    specialConditions: row.special_conditions,
    subtotalAmount: row.subtotal_amount,
    taxAmount: row.tax_amount,
    totalAmount: row.total_amount,
    status: row.status,
    sentAt: row.sent_at,
    approvedAt: row.approved_at,
    approvedByUserId: row.approved_by_user_id,
    rejectionReason: row.rejection_reason,
    pdfUrl: row.pdf_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function purchaseOrderItemRowToResponse(
  row: PurchaseOrderItemRow
): PurchaseOrderItemResponse {
  return {
    id: row.id,
    purchaseOrderId: row.purchase_order_id,
    description: row.description,
    quantity: row.quantity,
    unit: row.unit,
    unitPrice: row.unit_price,
    taxRate: row.tax_rate,
    amount: row.amount,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function validatePurchaseOrderInput(
  body: unknown,
  partial: boolean = false
): PurchaseOrderInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const record = body as Record<string, unknown>
  const result: PurchaseOrderInput = {}

  if (!partial || record.applicationId !== undefined) {
    if (record.applicationId === undefined) {
      return { error: 'applicationId is required' }
    }
    if (typeof record.applicationId !== 'string' || !isValidPrefixedId(record.applicationId, 'apl')) {
      return { error: 'applicationId must be a valid application ID' }
    }
    result.applicationId = record.applicationId
  }

  if (!partial || record.title !== undefined) {
    const title = validateRequiredString(record.title, 'title', 200)
    if (isErrorResult(title)) return title
    result.title = title
  }

  const description = trimOptionalString(record.description, 'description', 5000)
  if (isErrorResult(description)) return description
  if (description !== undefined) result.description = description

  const workLocation = trimOptionalString(record.workLocation, 'workLocation', 500)
  if (isErrorResult(workLocation)) return workLocation
  if (workLocation !== undefined) result.workLocation = workLocation

  const paymentTerms = trimOptionalString(record.paymentTerms, 'paymentTerms', 1000)
  if (isErrorResult(paymentTerms)) return paymentTerms
  if (paymentTerms !== undefined) result.paymentTerms = paymentTerms

  const paymentInformation = trimOptionalString(record.paymentInformation, 'paymentInformation', 1000)
  if (isErrorResult(paymentInformation)) return paymentInformation
  if (paymentInformation !== undefined) result.paymentInformation = paymentInformation

  const deliveryConditions = trimOptionalString(record.deliveryConditions, 'deliveryConditions', 1000)
  if (isErrorResult(deliveryConditions)) return deliveryConditions
  if (deliveryConditions !== undefined) result.deliveryConditions = deliveryConditions

  const specialConditions = trimOptionalString(record.specialConditions, 'specialConditions', 2000)
  if (isErrorResult(specialConditions)) return specialConditions
  if (specialConditions !== undefined) result.specialConditions = specialConditions

  const workPeriodStart = validateDate(record.workPeriodStart, 'workPeriodStart')
  if (isErrorResult(workPeriodStart)) return workPeriodStart
  if (workPeriodStart !== undefined) result.workPeriodStart = workPeriodStart

  const workPeriodEnd = validateDate(record.workPeriodEnd, 'workPeriodEnd')
  if (isErrorResult(workPeriodEnd)) return workPeriodEnd
  if (workPeriodEnd !== undefined) result.workPeriodEnd = workPeriodEnd

  if (
    result.workPeriodStart &&
    result.workPeriodEnd &&
    result.workPeriodEnd < result.workPeriodStart
  ) {
    return { error: 'workPeriodEnd must be on or after workPeriodStart' }
  }

  const items = validateItems(record.items, partial)
  if (isErrorResult(items)) return items
  if (items !== undefined) result.items = items

  return result
}
