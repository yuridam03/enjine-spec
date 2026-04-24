import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import {
  invoiceItemRowToResponse,
  invoiceRowToResponse,
  validateInvoiceInput,
} from '@/lib/invoice/helpers'
import { generateInvoiceNumber } from '@/lib/invoice/numbering'
import { calculateInvoiceTotals, calculateItemAmount } from '@/lib/invoice/tax'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/types/database'

type InvoiceRow = Database['public']['Tables']['invoices']['Row']
type InvoiceItemRow = Database['public']['Tables']['invoice_items']['Row']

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

async function cleanupInvoice(id: string) {
  await createAdminClient().from('invoices').delete().eq('id', id)
}

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await requireInvoiceUser()
  if (user instanceof NextResponse) return user
  const companyId = user.company_id as string
  const userId = user.user_id as string

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const validated = validateInvoiceInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()

  const { data: issuerCompany, error: issuerCompanyError } = await supabase
    .from('companies')
    .select('id, name, address, invoice_registration_number, status')
    .eq('id', companyId)
    .single()

  if (issuerCompanyError || !issuerCompany) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }
  if (issuerCompany.status !== 'active') {
    return NextResponse.json({ error: 'Active company required' }, { status: 403 })
  }

  if (validated.clientCompanyId) {
    const { data: clientCompany, error: clientCompanyError } = await supabase
      .from('companies')
      .select('id, name, address')
      .eq('id', validated.clientCompanyId)
      .single()

    if (clientCompanyError || !clientCompany) {
      return NextResponse.json({ error: 'Client company not found' }, { status: 404 })
    }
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
  const totals = calculateInvoiceTotals(validated.items ?? [])

  let invoiceNumber: string
  try {
    invoiceNumber = await generateInvoiceNumber(supabase, companyId)
  } catch {
    return NextResponse.json({ error: 'Failed to generate invoice number' }, { status: 500 })
  }

  const { data: invoice, error: invoiceError } = await supabase
    .from('invoices')
    .insert({
      company_id: companyId,
      client_company_id: validated.clientCompanyId ?? null,
      client_name: validated.clientName!,
      client_address: validated.clientAddress ?? null,
      project_id: validated.projectId ?? null,
      order_id: validated.orderId ?? null,
      invoice_number: invoiceNumber,
      issue_date: validated.issueDate!,
      due_date: validated.dueDate ?? null,
      subtotal_amount: totals.subtotalAmount,
      tax_amount_8: totals.taxAmount8,
      tax_amount_10: totals.taxAmount10,
      total_amount: totals.totalAmount,
      notes: validated.notes ?? null,
      created_by_user_id: userId,
    })
    .select()
    .single()

  if (invoiceError || !invoice) {
    return NextResponse.json({ error: 'Failed to create invoice' }, { status: 500 })
  }

  const { data: items, error: itemsError } = await supabase
    .from('invoice_items')
    .insert(itemPayload.map((item) => ({ ...item, invoice_id: invoice.id })))
    .select()

  if (itemsError) {
    await cleanupInvoice(invoice.id)
    return NextResponse.json({ error: 'Failed to create invoice items' }, { status: 500 })
  }

  return NextResponse.json(
    {
      invoice: {
        ...invoiceRowToResponse(invoice as InvoiceRow),
        items: ((items ?? []) as InvoiceItemRow[]).map((item) => invoiceItemRowToResponse(item)),
      },
    },
    { status: 201 }
  )
}

const SORT_OPTIONS = {
  issue_date_desc: { column: 'issue_date', ascending: false },
  created_at_desc: { column: 'created_at', ascending: false },
  total_amount_desc: { column: 'total_amount', ascending: false },
} as const

export async function GET(request: NextRequest) {
  const user = await requireInvoiceUser()
  if (user instanceof NextResponse) return user
  const companyId = user.company_id as string

  const status = request.nextUrl.searchParams.get('status')
  const clientName = request.nextUrl.searchParams.get('client_name')
  const issueDateFrom = request.nextUrl.searchParams.get('issue_date_from')
  const issueDateTo = request.nextUrl.searchParams.get('issue_date_to')
  const page = Math.max(Number(request.nextUrl.searchParams.get('page') ?? '1') || 1, 1)
  const perPage = Math.min(Math.max(Number(request.nextUrl.searchParams.get('per_page') ?? '20') || 20, 1), 100)
  const sort = request.nextUrl.searchParams.get('sort') as keyof typeof SORT_OPTIONS | null
  const from = (page - 1) * perPage
  const to = from + perPage - 1
  const order = SORT_OPTIONS[sort ?? 'created_at_desc'] ?? SORT_OPTIONS.created_at_desc

  let query = createAdminClient()
    .from('invoices')
    .select('*')
    .eq('company_id', companyId)
    .order(order.column, { ascending: order.ascending })
    .range(from, to)

  if (status) {
    query = query.eq('status', status)
  }
  if (clientName) {
    query = query.ilike('client_name', `%${clientName}%`)
  }
  if (issueDateFrom) {
    query = query.gte('issue_date', issueDateFrom)
  }
  if (issueDateTo) {
    query = query.lte('issue_date', issueDateTo)
  }

  const { data, error } = await query
  if (error) {
    return NextResponse.json({ error: 'Failed to fetch invoices' }, { status: 500 })
  }

  return NextResponse.json({
    invoices: ((data ?? []) as InvoiceRow[]).map((row) => invoiceRowToResponse(row)),
  })
}
