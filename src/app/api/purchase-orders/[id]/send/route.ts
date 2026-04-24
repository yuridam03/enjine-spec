import { NextRequest } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { notifyPurchaseOrderStatusChange } from '@/lib/purchase-orders/notifications'
import { postPurchaseOrderSystemMessage } from '@/lib/purchase-orders/chat-events'
import {
  getPurchaseOrderForAction,
  requirePurchaseOrderUser,
  statusActionSuccessResponse,
  updatePurchaseOrderStatus,
  ensureTransitionPermission,
} from '@/lib/purchase-orders/status-actions'
import { createAdminClient } from '@/lib/supabase/admin'

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: RouteContext) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await requirePurchaseOrderUser()
  if (user instanceof Response) return user

  const { id } = await params
  const purchaseOrder = await getPurchaseOrderForAction(id)
  if (purchaseOrder instanceof Response) return purchaseOrder

  const permissionError = ensureTransitionPermission(purchaseOrder, user, 'sent', 'draft')
  if (permissionError) return permissionError

  if (purchaseOrder.status === 'sent') {
    return statusActionSuccessResponse(purchaseOrder)
  }

  const { count, error: countError } = await createAdminClient()
    .from('purchase_order_items')
    .select('id', { count: 'exact', head: true })
    .eq('purchase_order_id', purchaseOrder.id)

  if (countError) {
    return Response.json({ error: 'Failed to validate purchase order items' }, { status: 500 })
  }
  if (!count) {
    return Response.json({ error: 'At least one purchase order item is required' }, { status: 400 })
  }

  const updated = await updatePurchaseOrderStatus({
    purchaseOrder,
    to: 'sent',
    changes: {
      sent_at: new Date().toISOString(),
      rejection_reason: null,
    },
    user,
    permissionFrom: 'draft',
  })
  if (updated instanceof Response) return updated

  const { data: orderingCompany } = await createAdminClient()
    .from('companies')
    .select('name')
    .eq('id', updated.ordering_company_id)
    .maybeSingle()

  notifyPurchaseOrderStatusChange({
    purchaseOrder: updated,
    type: 'purchase_order_sent',
    recipientCompanyId: updated.receiving_company_id,
    actorCompanyName: orderingCompany?.name ?? undefined,
  }).catch((error) => {
    console.error('Failed to dispatch purchase_order_sent notification:', error, {
      purchaseOrderId: updated.id,
    })
  })

  postPurchaseOrderSystemMessage({
    purchaseOrder: updated,
    actorUserId: user.user_id,
    eventType: 'sent',
  }).catch((error) => {
    console.error('Failed to post purchase_order_sent chat system message:', error, {
      purchaseOrderId: updated.id,
    })
  })

  return statusActionSuccessResponse(updated)
}
