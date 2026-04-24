import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { isValidPurchaseOrderId } from '@/lib/purchase-orders/helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import { STORAGE_BUCKETS } from '@/lib/supabase/storage'

type RouteContext = { params: Promise<{ id: string }> }

function canAccessPurchaseOrder(
  userCompanyId: string,
  purchaseOrder: { ordering_company_id: string | null; receiving_company_id: string | null }
) {
  return (
    purchaseOrder.ordering_company_id === userCompanyId ||
    purchaseOrder.receiving_company_id === userCompanyId
  )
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
  return {
    ...user,
    company_id: user.company_id,
  }
}

export async function GET(request: NextRequest, { params }: RouteContext) {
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
  const { data: purchaseOrder, error } = await supabase
    .from('purchase_orders')
    .select('id, ordering_company_id, receiving_company_id, pdf_url')
    .eq('id', id)
    .single()

  if (error || !purchaseOrder) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }
  if (!canAccessPurchaseOrder(user.company_id, purchaseOrder)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (!purchaseOrder.pdf_url) {
    return NextResponse.json({ error: 'Purchase order PDF not found' }, { status: 404 })
  }

  const { data: signedUrlData, error: signedUrlError } = await supabase.storage
    .from(STORAGE_BUCKETS.PURCHASE_ORDER_PDFS)
    .createSignedUrl(purchaseOrder.pdf_url, 3600)

  if (signedUrlError || !signedUrlData?.signedUrl) {
    return NextResponse.json({ error: 'Failed to generate signed URL' }, { status: 500 })
  }

  return NextResponse.redirect(signedUrlData.signedUrl)
}
