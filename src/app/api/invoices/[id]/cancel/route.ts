import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'

import { getCurrentUser } from '@/lib/auth/session'
import { invoiceRowToResponse, isValidInvoiceId } from '@/lib/invoice/helpers'
import { validateInvoiceCancellation } from '@/lib/invoice/status'
import { createAdminClient } from '@/lib/supabase/admin'
import type { InvoiceStatus } from '@/types/domain'
import type { Database } from '@/types/database'

type RouteContext = { params: Promise<{ id: string }> }
type InvoiceRow = Database['public']['Tables']['invoices']['Row']

async function requireInvoiceUser() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }
  return user
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await requireInvoiceUser()
  if (user instanceof NextResponse) return user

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
  if (invoice.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: payments, error: paymentsError } = await supabase
    .from('payment_records')
    .select('id')
    .eq('invoice_id', id)

  if (paymentsError) {
    return NextResponse.json({ error: 'Failed to fetch payment records' }, { status: 500 })
  }

  const validation = validateInvoiceCancellation({
    status: invoice.status as InvoiceStatus,
    paymentCount: payments?.length ?? 0,
  })
  if (!validation.ok) {
    const status = validation.error === 'Cannot cancel an invoice with payment records' ? 409 : 400
    return NextResponse.json({ error: validation.error }, { status })
  }

  const { data: updatedInvoice, error: updateError } = await supabase
    .from('invoices')
    .update({ status: 'cancelled' })
    .eq('id', id)
    .select('*')
    .single()

  if (updateError || !updatedInvoice) {
    return NextResponse.json({ error: 'Failed to cancel invoice' }, { status: 500 })
  }

  return NextResponse.json({ invoice: invoiceRowToResponse(updatedInvoice as InvoiceRow) })
}
