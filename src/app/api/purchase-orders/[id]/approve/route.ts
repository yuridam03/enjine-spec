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

  const permissionError = ensureTransitionPermission(purchaseOrder, user, 'approved', 'sent')
  if (permissionError) return permissionError

  if (purchaseOrder.status === 'approved') {
    return statusActionSuccessResponse(purchaseOrder)
  }

  const updated = await updatePurchaseOrderStatus({
    purchaseOrder,
    to: 'approved',
    changes: {
      approved_at: new Date().toISOString(),
      approved_by_user_id: user.user_id,
    },
    user,
    permissionFrom: 'sent',
  })
  if (updated instanceof Response) return updated

  notifyPurchaseOrderStatusChange({
    purchaseOrder: updated,
    type: 'purchase_order_approved',
    recipientCompanyId: updated.ordering_company_id,
  }).catch((error) => {
    console.error('Failed to dispatch purchase_order_approved notification:', error, {
      purchaseOrderId: updated.id,
    })
  })

  postPurchaseOrderSystemMessage({
    purchaseOrder: updated,
    actorUserId: user.user_id,
    eventType: 'approved',
  }).catch((error) => {
    console.error('Failed to post purchase_order_approved chat system message:', error, {
      purchaseOrderId: updated.id,
    })
  })

  return statusActionSuccessResponse(updated)
}
