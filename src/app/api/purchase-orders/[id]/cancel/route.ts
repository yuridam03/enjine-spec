import { NextRequest } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { notifyPurchaseOrderStatusChange } from '@/lib/purchase-orders/notifications'
import { postPurchaseOrderSystemMessage } from '@/lib/purchase-orders/chat-events'
import {
  ensureTransitionPermission,
  getPurchaseOrderForAction,
  requirePurchaseOrderUser,
  statusActionSuccessResponse,
  updatePurchaseOrderStatus,
} from '@/lib/purchase-orders/status-actions'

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

  const permissionError = ensureTransitionPermission(purchaseOrder, user, 'cancelled', 'draft')
  if (permissionError) return permissionError

  if (purchaseOrder.status === 'cancelled') {
    return statusActionSuccessResponse(purchaseOrder)
  }

  const updated = await updatePurchaseOrderStatus({
    purchaseOrder,
    to: 'cancelled',
    user,
    permissionFrom: 'draft',
  })
  if (updated instanceof Response) return updated

  if (purchaseOrder.status === 'sent' || purchaseOrder.status === 'approved') {
    notifyPurchaseOrderStatusChange({
      purchaseOrder: updated,
      type: 'purchase_order_cancelled',
      recipientCompanyId: updated.receiving_company_id,
    }).catch((error) => {
      console.error('Failed to dispatch purchase_order_cancelled notification:', error, {
        purchaseOrderId: updated.id,
      })
    })
  }

  postPurchaseOrderSystemMessage({
    purchaseOrder: updated,
    actorUserId: user.user_id,
    eventType: 'cancelled',
  }).catch((error) => {
    console.error('Failed to post purchase_order_cancelled chat system message:', error, {
      purchaseOrderId: updated.id,
    })
  })

  return statusActionSuccessResponse(updated)
}
