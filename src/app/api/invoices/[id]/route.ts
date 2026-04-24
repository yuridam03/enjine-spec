import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import {
  invoiceItemRowToResponse,
  invoiceRowToResponse,
  isValidInvoiceId,
  paymentRecordRowToResponse,
  validateInvoiceInput,
} from '@/lib/invoice/helpers'
import { calculateInvoiceTotals, calculateItemAmount } from '@/lib/invoice/tax'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/types/database'

type InvoiceRow = Database['public']['Tables']['invoices']['Row']
type InvoiceItemRow = Database['public']['Tables']['invoice_items']['Row']
type PaymentRecordRow = Database['public']['Tables']['payment_records']['Row']
type ReplaceInvoiceDraftResult = {
  invoice: InvoiceRow
  items: InvoiceItemRow[]
}
type RouteContext = { params: Promise<{ id: string }> }
type UntypedRpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>

async function requireInvoiceUser() {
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
  const user = await requireInvoiceUser()
  if (user instanceof NextResponse) return user
  const companyId = user.company_id as string

  const { id } = await params
  if (!isValidInvoiceId(id)) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: invoice, error: invoiceError } = await supabase
    .from('invoices')
    .select('*')
    .eq('id', id)
    .single()

  if (invoiceError || !invoice) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }
  if (invoice.company_id !== companyId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: items, error: itemsError } = await supabase
    .from('invoice_items')
    .select('*')
    .eq('invoice_id', id)
    .order('sort_order', { ascending: true })

  if (itemsError) {
    return NextResponse.json({ error: 'Failed to fetch invoice items' }, { status: 500 })
  }

  const { data: payments, error: paymentsError } = await supabase
    .from('payment_records')
    .select('*')
    .eq('invoice_id', id)
    .order('payment_date', { ascending: false })

  if (paymentsError) {
    return NextResponse.json({ error: 'Failed to fetch payment records' }, { status: 500 })
  }

  return NextResponse.json({
    invoice: {
      ...invoiceRowToResponse(invoice as InvoiceRow),
      items: ((items ?? []) as InvoiceItemRow[]).map((item) => invoiceItemRowToResponse(item)),
      paymentRecords: ((payments ?? []) as PaymentRecordRow[]).map((record) =>
        paymentRecordRowToResponse(record)
      ),
    },
  })
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await requireInvoiceUser()
  if (user instanceof NextResponse) return user
  const companyId = user.company_id as string

  const { id } = await params
  if (!isValidInvoiceId(id)) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: existing, error: existingError } = await supabase
    .from('invoices')
    .select('*')
    .eq('id', id)
    .single()

  if (existingError || !existing) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }
  if (existing.company_id !== companyId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (existing.status !== 'draft') {
    return NextResponse.json({ error: 'Only draft invoices can be updated' }, { status: 403 })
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
    return NextResponse.json({ error: 'Invoice has been updated by another user' }, { status: 409 })
  }

  const validated = validateInvoiceInput(body, true)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }
  if (validated.items === undefined) {
    return NextResponse.json({ error: 'items is required' }, { status: 400 })
  }

  const nextItems = validated.items.map((item, index) => ({
    description: item.description,
    quantity: item.quantity,
    unit: item.unit,
    unit_price: item.unitPrice,
    tax_rate: item.taxRate,
    amount: calculateItemAmount(item.quantity, item.unitPrice),
    sort_order: index,
  }))
  const totals = calculateInvoiceTotals(validated.items)

  const rpc = supabase.rpc as unknown as UntypedRpc
  const { data: replaced, error: replaceError } = await rpc('replace_invoice_draft', {
    p_invoice_id: id,
    p_updated_at: existing.updated_at,
    p_client_company_id:
      validated.clientCompanyId !== undefined ? validated.clientCompanyId : existing.client_company_id,
    p_client_name: validated.clientName ?? existing.client_name,
    p_client_address:
      validated.clientAddress !== undefined ? validated.clientAddress : existing.client_address,
    p_project_id: validated.projectId !== undefined ? validated.projectId : existing.project_id,
    p_order_id: validated.orderId !== undefined ? validated.orderId : existing.order_id,
    p_issue_date: validated.issueDate ?? existing.issue_date,
    p_due_date: validated.dueDate !== undefined ? validated.dueDate : existing.due_date,
    p_notes: validated.notes !== undefined ? validated.notes : existing.notes,
    p_subtotal_amount: totals.subtotalAmount,
    p_tax_amount_8: totals.taxAmount8,
    p_tax_amount_10: totals.taxAmount10,
    p_total_amount: totals.totalAmount,
    p_items: nextItems,
  })

  if (replaceError) {
    return NextResponse.json({ error: 'Failed to replace invoice items' }, { status: 500 })
  }

  const result = replaced as ReplaceInvoiceDraftResult | null
  if (!result) {
    return NextResponse.json({ error: 'Invoice has been updated by another user' }, { status: 409 })
  }

  return NextResponse.json({
    invoice: {
      ...invoiceRowToResponse(result.invoice),
      items: result.items.map((item) => invoiceItemRowToResponse(item)),
    },
  })
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const user = await requireInvoiceUser()
  if (user instanceof NextResponse) return user
  const companyId = user.company_id as string

  const { id } = await params
  if (!isValidInvoiceId(id)) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: existing, error: existingError } = await supabase
    .from('invoices')
    .select('id, company_id, status')
    .eq('id', id)
    .single()

  if (existingError || !existing) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }
  if (existing.company_id !== companyId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (existing.status !== 'draft') {
    return NextResponse.json({ error: 'Only draft invoices can be deleted' }, { status: 403 })
  }

  const { error: deleteError } = await supabase.from('invoices').delete().eq('id', id)
  if (deleteError) {
    return NextResponse.json({ error: 'Failed to delete invoice' }, { status: 500 })
  }

  return new NextResponse(null, { status: 204 })
}
