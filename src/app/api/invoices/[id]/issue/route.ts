import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'

import { getCurrentUser } from '@/lib/auth/session'
import { renderInvoicePdf } from '@/lib/invoice/pdf'
import { invoiceRowToResponse, isValidInvoiceId } from '@/lib/invoice/helpers'
import { validateInvoiceIssue } from '@/lib/invoice/status'
import { createAdminClient } from '@/lib/supabase/admin'
import { buildInvoicePdfPath, STORAGE_BUCKETS } from '@/lib/supabase/storage'
import type { InvoiceStatus } from '@/types/domain'
import type { Database } from '@/types/database'

type RouteContext = { params: Promise<{ id: string }> }
type InvoiceRow = Database['public']['Tables']['invoices']['Row']
type InvoiceItemRow = Database['public']['Tables']['invoice_items']['Row']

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

  const { data: items, error: itemsError } = await supabase
    .from('invoice_items')
    .select('*')
    .eq('invoice_id', id)
    .order('sort_order', { ascending: true })

  if (itemsError) {
    return NextResponse.json({ error: 'Failed to fetch invoice items' }, { status: 500 })
  }

  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, name, address, invoice_registration_number')
    .eq('id', invoice.company_id)
    .single()

  if (companyError || !company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  const issueValidation = validateInvoiceIssue({
    status: invoice.status as InvoiceStatus,
    itemCount: items?.length ?? 0,
    invoiceRegistrationNumber: company.invoice_registration_number,
  })
  if (!issueValidation.ok) {
    return NextResponse.json({ error: issueValidation.error }, { status: 400 })
  }

  const filePath = buildInvoicePdfPath(invoice.company_id, invoice.id, `${invoice.invoice_number}.pdf`)
  const snapshotInvoice: InvoiceRow = {
    ...(invoice as InvoiceRow),
    issuer_name: company.name,
    issuer_address: company.address,
    issuer_registration_number: company.invoice_registration_number,
    client_name_snapshot: invoice.client_name,
    client_address_snapshot: invoice.client_address,
  }
  const pdfBuffer = await renderInvoicePdf({
    invoice: snapshotInvoice,
    items: (items ?? []) as InvoiceItemRow[],
  })

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKETS.INVOICE_PDFS)
    .upload(filePath, pdfBuffer, {
      contentType: 'application/pdf',
      upsert: true,
    })

  if (uploadError) {
    return NextResponse.json({ error: 'Failed to upload invoice PDF' }, { status: 500 })
  }

  const { data: updatedInvoice, error: updateError } = await supabase
    .from('invoices')
    .update({
      status: 'issued',
      issued_at: new Date().toISOString(),
      pdf_url: filePath,
      issuer_name: company.name,
      issuer_address: company.address,
      issuer_registration_number: company.invoice_registration_number,
      client_name_snapshot: invoice.client_name,
      client_address_snapshot: invoice.client_address,
    })
    .eq('id', id)
    .select('*')
    .single()

  if (updateError || !updatedInvoice) {
    return NextResponse.json({ error: 'Failed to issue invoice' }, { status: 500 })
  }

  return NextResponse.json({ invoice: invoiceRowToResponse(updatedInvoice as InvoiceRow) })
}
