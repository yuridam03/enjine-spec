import { NextRequest, NextResponse } from 'next/server'

import { getCurrentUser } from '@/lib/auth/session'
import { renderInvoicePdf } from '@/lib/invoice/pdf'
import { isValidInvoiceId } from '@/lib/invoice/helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import { buildInvoicePdfPath, STORAGE_BUCKETS } from '@/lib/supabase/storage'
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

async function fetchInvoiceWithItems(supabase: ReturnType<typeof createAdminClient>, id: string) {
  const { data: invoice, error: invoiceError } = await supabase
    .from('invoices')
    .select('*')
    .eq('id', id)
    .single()

  if (invoiceError || !invoice) return { invoice: null, items: null }

  const { data: items, error: itemsError } = await supabase
    .from('invoice_items')
    .select('*')
    .eq('invoice_id', id)
    .order('sort_order', { ascending: true })

  if (itemsError) return { invoice: null, items: null }

  return {
    invoice: invoice as InvoiceRow,
    items: (items ?? []) as InvoiceItemRow[],
  }
}

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const user = await requireInvoiceUser()
  if (user instanceof NextResponse) return user

  const { id } = await params
  if (!isValidInvoiceId(id)) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const loaded = await fetchInvoiceWithItems(supabase, id)
  if (!loaded.invoice || !loaded.items) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  }
  if (loaded.invoice.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  if (loaded.invoice.status === 'draft') {
    const pdfBuffer = await renderInvoicePdf({
      invoice: loaded.invoice,
      items: loaded.items,
      preview: true,
    })
    return new NextResponse(Buffer.from(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${loaded.invoice.invoice_number}-draft.pdf"`,
      },
    })
  }

  const existingPdfPath = loaded.invoice.pdf_url
  if (existingPdfPath) {
    const { data: signedUrlData, error: signedUrlError } = await supabase.storage
      .from(STORAGE_BUCKETS.INVOICE_PDFS)
      .createSignedUrl(existingPdfPath, 3600)

    if (signedUrlError || !signedUrlData?.signedUrl) {
      return NextResponse.json({ error: 'Failed to generate signed URL' }, { status: 500 })
    }

    return NextResponse.redirect(signedUrlData.signedUrl)
  }

  const regeneratedPdf = await renderInvoicePdf({
    invoice: loaded.invoice,
    items: loaded.items,
  })
  const filePath = buildInvoicePdfPath(
    loaded.invoice.company_id,
    loaded.invoice.id,
    `${loaded.invoice.invoice_number}.pdf`
  )

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKETS.INVOICE_PDFS)
    .upload(filePath, regeneratedPdf, {
      contentType: 'application/pdf',
      upsert: true,
    })
  if (uploadError) {
    return NextResponse.json({ error: 'Failed to upload invoice PDF' }, { status: 500 })
  }

  const { error: updateError } = await supabase
    .from('invoices')
    .update({ pdf_url: filePath })
    .eq('id', id)

  if (updateError) {
    return NextResponse.json({ error: 'Failed to update invoice PDF path' }, { status: 500 })
  }

  const { data: signedUrlData, error: signedUrlError } = await supabase.storage
    .from(STORAGE_BUCKETS.INVOICE_PDFS)
    .createSignedUrl(filePath, 3600)

  if (signedUrlError || !signedUrlData?.signedUrl) {
    return NextResponse.json({ error: 'Failed to generate signed URL' }, { status: 500 })
  }

  return NextResponse.redirect(signedUrlData.signedUrl)
}
