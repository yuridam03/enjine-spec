import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'

import { getCurrentUser } from '@/lib/auth/session'
import { renderPurchaseOrderPdf } from '@/lib/pdf/purchase-order-template'
import { isValidPurchaseOrderId } from '@/lib/purchase-orders/helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import { STORAGE_BUCKETS, buildPurchaseOrderPdfPath } from '@/lib/supabase/storage'

type RouteContext = { params: Promise<{ id: string }> }
type PurchaseOrderPdfStorageTarget = {
  id: string
  ordering_company_id: string | null
  order_number: string | null
}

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

function canAccessPurchaseOrder(
  userCompanyId: string,
  purchaseOrder: { ordering_company_id: string | null; receiving_company_id: string | null }
): boolean {
  return (
    purchaseOrder.ordering_company_id === userCompanyId ||
    purchaseOrder.receiving_company_id === userCompanyId
  )
}

function buildPdfFileName(orderNumber: string): string {
  return `${orderNumber}.pdf`
}

function hasPdfStoragePathRequirements(
  purchaseOrder: PurchaseOrderPdfStorageTarget
): purchaseOrder is PurchaseOrderPdfStorageTarget & {
  ordering_company_id: string
  order_number: string
} {
  return Boolean(purchaseOrder.ordering_company_id && purchaseOrder.order_number)
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await requirePurchaseOrderUser()
  if (user instanceof NextResponse) return user
  const userCompanyId = user.company_id
  if (!userCompanyId) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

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
      project:projects!purchase_orders_project_id_fkey(id, title, location, start_date, end_date)
    `)
    .eq('id', id)
    .single()

  if (error || !purchaseOrder) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }
  if (!canAccessPurchaseOrder(userCompanyId, purchaseOrder)) {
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
  if (!hasPdfStoragePathRequirements(purchaseOrder)) {
    return NextResponse.json({ error: 'Purchase order PDF metadata is incomplete' }, { status: 500 })
  }

  const pdfBuffer = await renderPurchaseOrderPdf({
    purchaseOrder,
    items: items ?? [],
    orderingCompany: purchaseOrder.ordering_company,
    receivingCompany: purchaseOrder.receiving_company,
    project: purchaseOrder.project,
  })

  const filePath = buildPurchaseOrderPdfPath(
    purchaseOrder.ordering_company_id,
    purchaseOrder.id,
    buildPdfFileName(purchaseOrder.order_number)
  )

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKETS.PURCHASE_ORDER_PDFS)
    .upload(filePath, pdfBuffer, {
      contentType: 'application/pdf',
      upsert: true,
    })

  if (uploadError) {
    return NextResponse.json({ error: 'Failed to upload purchase order PDF' }, { status: 500 })
  }

  const { error: updateError } = await supabase
    .from('purchase_orders')
    .update({ pdf_url: filePath })
    .eq('id', id)
    .select('id, pdf_url')
    .single()

  if (updateError) {
    return NextResponse.json({ error: 'Failed to update purchase order PDF path' }, { status: 500 })
  }

  const { data: signedUrlData, error: signedUrlError } = await supabase.storage
    .from(STORAGE_BUCKETS.PURCHASE_ORDER_PDFS)
    .createSignedUrl(filePath, 3600)

  if (signedUrlError || !signedUrlData?.signedUrl) {
    return NextResponse.json({ error: 'Failed to generate signed URL' }, { status: 500 })
  }

  return NextResponse.json({ pdfUrl: signedUrlData.signedUrl })
}

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const user = await requirePurchaseOrderUser()
  if (user instanceof NextResponse) return user
  const userCompanyId = user.company_id
  if (!userCompanyId) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPurchaseOrderId(id)) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: purchaseOrder, error } = await supabase
    .from('purchase_orders')
    .select('id, ordering_company_id, receiving_company_id, pdf_url')
    .eq('id', id)
    .single()

  if (error || !purchaseOrder) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }
  if (!canAccessPurchaseOrder(userCompanyId, purchaseOrder)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (!purchaseOrder.pdf_url) {
    return NextResponse.json({ error: 'Purchase order PDF not found' }, { status: 404 })
  }
  const pdfPath = purchaseOrder.pdf_url

  const { data: signedUrlData, error: signedUrlError } = await supabase.storage
    .from(STORAGE_BUCKETS.PURCHASE_ORDER_PDFS)
    .createSignedUrl(pdfPath, 3600)

  if (signedUrlError || !signedUrlData?.signedUrl) {
    return NextResponse.json({ error: 'Failed to generate signed URL' }, { status: 500 })
  }

  return NextResponse.json({ downloadUrl: signedUrlData.signedUrl })
}
