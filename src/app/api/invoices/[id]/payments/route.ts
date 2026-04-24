import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'

import { getCurrentUser } from '@/lib/auth/session'
import { isValidInvoiceId, paymentRecordRowToResponse } from '@/lib/invoice/helpers'
import { validateInvoicePaymentInput } from '@/lib/invoice/status'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/types/database'

type RouteContext = { params: Promise<{ id: string }> }
type PaymentRecordRow = Database['public']['Tables']['payment_records']['Row']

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

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const validated = validateInvoicePaymentInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data: invoice, error: invoiceError } = await supabase
    .from('invoices')
    .select('id, company_id, status')
    .eq('id', id)
    .single()

  if (invoiceError || !invoice) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }
  if (invoice.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (invoice.status !== 'issued') {
    return NextResponse.json({ error: 'Only issued invoices can accept payments' }, { status: 400 })
  }

  const { data: paymentRecord, error: paymentError } = await supabase
    .from('payment_records')
    .insert({
      invoice_id: id,
      amount: validated.amount,
      payment_date: validated.paymentDate,
      payment_method: validated.paymentMethod,
      notes: validated.notes,
      recorded_by_user_id: user.user_id,
    })
    .select('*')
    .single()

  if (paymentError || !paymentRecord) {
    return NextResponse.json({ error: 'Failed to create payment record' }, { status: 500 })
  }

  return NextResponse.json(
    { paymentRecord: paymentRecordRowToResponse(paymentRecord as PaymentRecordRow) },
    { status: 201 }
  )
}
