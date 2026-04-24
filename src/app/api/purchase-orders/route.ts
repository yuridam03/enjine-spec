import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  purchaseOrderItemRowToResponse,
  purchaseOrderRowToResponse,
  validatePurchaseOrderInput,
} from '@/lib/purchase-orders/helpers'
import { calculateItemAmount, calculateTaxSummary } from '@/lib/purchase-orders/tax-calculator'
import type { Database } from '@/types/database'

type PurchaseOrderRow = Database['public']['Tables']['purchase_orders']['Row']
type PurchaseOrderItemRow = Database['public']['Tables']['purchase_order_items']['Row']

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

async function cleanupPurchaseOrder(id: string) {
  await createAdminClient()
    .from('purchase_orders')
    .delete()
    .eq('id', id)
}

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await requirePurchaseOrderUser()
  if (user instanceof NextResponse) return user

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const validated = validatePurchaseOrderInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()

  const { data: application, error: applicationError } = await supabase
    .from('applications')
    .select('id, project_id, applicant_company_id, status')
    .eq('id', validated.applicationId!)
    .single()

  if (applicationError || !application) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }
  if (application.status !== 'approved') {
    return NextResponse.json({ error: 'Approved application is required' }, { status: 400 })
  }

  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, company_id, title')
    .eq('id', application.project_id)
    .single()

  if (projectError || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (application.project_id !== project.id) {
    return NextResponse.json({ error: 'Application and project are inconsistent' }, { status: 400 })
  }
  if (project.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: orderNumber, error: orderNumberError } = await supabase.rpc('generate_order_number')
  if (orderNumberError || typeof orderNumber !== 'string') {
    return NextResponse.json({ error: 'Failed to generate order number' }, { status: 500 })
  }

  const itemPayload = (validated.items ?? []).map((item, index) => ({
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

  const { data: purchaseOrder, error: orderInsertError } = await supabase
    .from('purchase_orders')
    .insert({
      order_number: orderNumber,
      application_id: application.id,
      project_id: project.id,
      ordering_company_id: user.company_id,
      receiving_company_id: application.applicant_company_id,
      created_by_user_id: user.user_id,
      title: validated.title!,
      description: validated.description ?? null,
      work_location: validated.workLocation ?? null,
      work_period_start: validated.workPeriodStart ?? null,
      work_period_end: validated.workPeriodEnd ?? null,
      payment_terms: validated.paymentTerms ?? null,
      payment_information: validated.paymentInformation ?? null,
      delivery_conditions: validated.deliveryConditions ?? null,
      special_conditions: validated.specialConditions ?? null,
      subtotal_amount: 0,
      tax_amount: 0,
      total_amount: 0,
    })
    .select()
    .single()

  if (orderInsertError || !purchaseOrder) {
    return NextResponse.json({ error: 'Failed to create purchase order' }, { status: 500 })
  }

  let insertedItems: PurchaseOrderItemRow[] = []
  if (itemPayload.length > 0) {
    const { data: itemRows, error: itemInsertError } = await supabase
      .from('purchase_order_items')
      .insert(
        itemPayload.map((item) => ({
          ...item,
          purchase_order_id: purchaseOrder.id,
        }))
      )
      .select()

    if (itemInsertError) {
      await cleanupPurchaseOrder(purchaseOrder.id)
      return NextResponse.json({ error: 'Failed to create purchase order items' }, { status: 500 })
    }
    insertedItems = (itemRows ?? []) as PurchaseOrderItemRow[]
  }

  const { data: updatedPurchaseOrder, error: updateError } = await supabase
    .from('purchase_orders')
    .update({
      subtotal_amount: summary.subtotalAmount,
      tax_amount: summary.taxAmount,
      total_amount: summary.totalAmount,
    })
    .eq('id', purchaseOrder.id)
    .select()
    .single()

  if (updateError || !updatedPurchaseOrder) {
    await cleanupPurchaseOrder(purchaseOrder.id)
    return NextResponse.json({ error: 'Failed to finalize purchase order totals' }, { status: 500 })
  }

  return NextResponse.json(
    {
      purchaseOrder: {
        ...purchaseOrderRowToResponse(updatedPurchaseOrder as PurchaseOrderRow),
        items: insertedItems.map((item) => purchaseOrderItemRowToResponse(item)),
      },
    },
    { status: 201 }
  )
}

export async function GET(request: NextRequest) {
  const user = await requirePurchaseOrderUser()
  if (user instanceof NextResponse) return user

  const role = request.nextUrl.searchParams.get('role')
  const status = request.nextUrl.searchParams.get('status')
  const companyId = user.company_id as string
  const page = Math.max(Number(request.nextUrl.searchParams.get('page') ?? '1') || 1, 1)
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? '20') || 20, 1), 100)
  const from = (page - 1) * limit
  const to = from + limit - 1

  let query = createAdminClient()
    .from('purchase_orders')
    .select(`
      *,
      ordering_company:companies!purchase_orders_ordering_company_id_fkey(id, name),
      receiving_company:companies!purchase_orders_receiving_company_id_fkey(id, name),
      project:projects!purchase_orders_project_id_fkey(id, title)
    `)
    .order('created_at', { ascending: false })
    .range(from, to)

  if (role === 'ordering') {
    query = query.eq('ordering_company_id', companyId)
  } else if (role === 'receiving') {
    query = query.eq('receiving_company_id', companyId)
  } else {
    query = query.or(
      `ordering_company_id.eq.${companyId},receiving_company_id.eq.${companyId}`
    )
  }

  if (status) {
    query = query.eq('status', status)
  }

  const { data, error } = await query
  if (error) {
    return NextResponse.json({ error: 'Failed to fetch purchase orders' }, { status: 500 })
  }

  const purchaseOrders = ((data ?? []) as Array<PurchaseOrderRow & Record<string, unknown>>).map((row) => ({
    ...purchaseOrderRowToResponse(row),
    orderingCompany: row.ordering_company as { id: string; name: string } | null,
    receivingCompany: row.receiving_company as { id: string; name: string } | null,
    project: row.project as { id: string; title: string } | null,
  }))

  return NextResponse.json({ purchaseOrders })
}
