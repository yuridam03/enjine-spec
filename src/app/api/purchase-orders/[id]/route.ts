import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  isValidPurchaseOrderId,
  purchaseOrderItemRowToResponse,
  purchaseOrderRowToResponse,
  validatePurchaseOrderInput,
} from '@/lib/purchase-orders/helpers'
import { calculateItemAmount, calculateTaxSummary } from '@/lib/purchase-orders/tax-calculator'
import type { Database } from '@/types/database'

type PurchaseOrderRow = Database['public']['Tables']['purchase_orders']['Row']
type PurchaseOrderItemRow = Database['public']['Tables']['purchase_order_items']['Row']
interface ReplacePurchaseOrderDraftResult {
  purchase_order: PurchaseOrderRow
  items: PurchaseOrderItemRow[]
}
type RouteContext = { params: Promise<{ id: string }> }

async function requirePurchaseOrderUser() {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }
  return user
}

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const user = await requirePurchaseOrderUser()
  if (user instanceof NextResponse) return user

  const { id } = await params
  if (!isValidPurchaseOrderId(id)) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: purchaseOrder, error } = await supabase
    .from('purchase_orders')
    .select(`
      *,
      ordering_company:companies!purchase_orders_ordering_company_id_fkey(id, name, address, contact_info),
      receiving_company:companies!purchase_orders_receiving_company_id_fkey(id, name, address, contact_info),
      project:projects!purchase_orders_project_id_fkey(id, title, description, location, start_date, end_date),
      created_by_user:users!purchase_orders_created_by_user_id_fkey(id, display_name)
    `)
    .eq('id', id)
    .single()

  if (error || !purchaseOrder) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }
  if (
    purchaseOrder.ordering_company_id !== user.company_id &&
    purchaseOrder.receiving_company_id !== user.company_id
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: items, error: itemsError } = await supabase
    .from('purchase_order_items')
    .select('*')
    .eq('purchase_order_id', id)
    .order('sort_order', { ascending: true })

  if (itemsError) {
    return NextResponse.json({ error: 'Failed to fetch purchase order items' }, { status: 500 })
  }

  return NextResponse.json({
    purchaseOrder: {
      ...purchaseOrderRowToResponse(purchaseOrder as PurchaseOrderRow),
      items: ((items ?? []) as PurchaseOrderItemRow[]).map((item) => purchaseOrderItemRowToResponse(item)),
      orderingCompany: mapCompany(purchaseOrder.ordering_company as Record<string, unknown> | null),
      receivingCompany: mapCompany(purchaseOrder.receiving_company as Record<string, unknown> | null),
      project: mapProject(purchaseOrder.project as Record<string, unknown> | null),
      createdByUser: mapCreatedByUser(purchaseOrder.created_by_user as Record<string, unknown> | null),
    },
  })
}

export async function PUT(request: NextRequest, { params }: RouteContext) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  const user = await requirePurchaseOrderUser()
  if (user instanceof NextResponse) return user

  const { id } = await params
  if (!isValidPurchaseOrderId(id)) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: existing, error: fetchError } = await supabase
    .from('purchase_orders')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }
  if (existing.ordering_company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (existing.status !== 'draft') {
    return NextResponse.json({ error: 'Only draft purchase orders can be updated' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!body || typeof body !== 'object' || typeof (body as Record<string, unknown>).updatedAt !== 'string') {
    return NextResponse.json({ error: 'updatedAt is required' }, { status: 400 })
  }
  if ((body as Record<string, unknown>).updatedAt !== existing.updated_at) {
    return NextResponse.json({ error: 'Purchase order has been updated by another user' }, { status: 409 })
  }

  const validated = validatePurchaseOrderInput(body, true)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }
  if (validated.items === undefined) {
    return NextResponse.json({ error: 'items is required' }, { status: 400 })
  }

  const itemPayload = validated.items.map((item, index) => ({
    purchase_order_id: id,
    description: item.description,
    quantity: item.quantity,
    unit: item.unit,
    unit_price: item.unitPrice,
    tax_rate: item.taxRate,
    amount: calculateItemAmount(item.quantity, item.unitPrice),
    sort_order: index,
  }))
  const summary = calculateTaxSummary(
    itemPayload.map((item) => ({ amount: item.amount, taxRate: item.tax_rate }))
  )

  // The generated Supabase types currently mark these RPC args as non-null strings,
  // but the SQL function accepts null for the optional text/date fields.
  const replaceDraftArgs = {
    p_purchase_order_id: id,
    p_updated_at: existing.updated_at,
    p_title: validated.title ?? existing.title,
    p_description: validated.description !== undefined ? validated.description : existing.description,
    p_work_location: validated.workLocation !== undefined ? validated.workLocation : existing.work_location,
    p_work_period_start:
      validated.workPeriodStart !== undefined
        ? validated.workPeriodStart
        : existing.work_period_start,
    p_work_period_end:
      validated.workPeriodEnd !== undefined ? validated.workPeriodEnd : existing.work_period_end,
    p_payment_terms:
      validated.paymentTerms !== undefined ? validated.paymentTerms : existing.payment_terms,
    p_payment_information:
      validated.paymentInformation !== undefined
        ? validated.paymentInformation
        : existing.payment_information,
    p_delivery_conditions:
      validated.deliveryConditions !== undefined
        ? validated.deliveryConditions
        : existing.delivery_conditions,
    p_special_conditions:
      validated.specialConditions !== undefined
        ? validated.specialConditions
        : existing.special_conditions,
    p_subtotal_amount: summary.subtotalAmount,
    p_tax_amount: summary.taxAmount,
    p_total_amount: summary.totalAmount,
    p_items: itemPayload,
  } as unknown as Database['public']['Functions']['replace_purchase_order_draft']['Args']

  const { data: replacedPurchaseOrder, error: replaceError } = await supabase.rpc(
    'replace_purchase_order_draft',
    replaceDraftArgs
  )

  if (replaceError) {
    return NextResponse.json({ error: 'Failed to replace purchase order items' }, { status: 500 })
  }

  const result = replacedPurchaseOrder as ReplacePurchaseOrderDraftResult | null
  if (!result) {
    return NextResponse.json({ error: 'Purchase order has been updated by another user' }, { status: 409 })
  }

  const updatedPurchaseOrder = result.purchase_order as PurchaseOrderRow
  const insertedItems = (result.items ?? []) as PurchaseOrderItemRow[]

  return NextResponse.json({
    purchaseOrder: {
      ...purchaseOrderRowToResponse(updatedPurchaseOrder),
      items: insertedItems.map((item) => purchaseOrderItemRowToResponse(item)),
    },
  })
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const user = await requirePurchaseOrderUser()
  if (user instanceof NextResponse) return user

  const { id } = await params
  if (!isValidPurchaseOrderId(id)) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: existing, error: fetchError } = await supabase
    .from('purchase_orders')
    .select('id, ordering_company_id, status')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }
  if (existing.ordering_company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (existing.status !== 'draft') {
    return NextResponse.json({ error: 'Only draft purchase orders can be deleted' }, { status: 403 })
  }

  const { error: deleteError } = await supabase
    .from('purchase_orders')
    .delete()
    .eq('id', id)

  if (deleteError) {
    return NextResponse.json({ error: 'Failed to delete purchase order' }, { status: 500 })
  }

  return new NextResponse(null, { status: 204 })
}

function mapCompany(company: Record<string, unknown> | null) {
  if (!company) return null
  return {
    id: company.id as string,
    name: company.name as string,
    address: (company.address as string) ?? null,
    contactInfo: (company.contact_info as string) ?? null,
  }
}

function mapProject(project: Record<string, unknown> | null) {
  if (!project) return null
  return {
    id: project.id as string,
    title: project.title as string,
    description: (project.description as string) ?? null,
    location: (project.location as string) ?? null,
    startDate: (project.start_date as string) ?? null,
    endDate: (project.end_date as string) ?? null,
  }
}

function mapCreatedByUser(user: Record<string, unknown> | null) {
  if (!user) return null
  return {
    id: user.id as string,
    displayName: user.display_name as string,
  }
}
