import { NextRequest } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { notifyPurchaseOrderStatusChange } from '@/lib/purchase-orders/notifications'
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

  const permissionError = ensureTransitionPermission(purchaseOrder, user, 'completed', 'approved')
  if (permissionError) return permissionError

  if (purchaseOrder.status === 'completed') {
    return statusActionSuccessResponse(purchaseOrder)
  }

  const updated = await updatePurchaseOrderStatus({
    purchaseOrder,
    to: 'completed',
    user,
    permissionFrom: 'approved',
  })
  if (updated instanceof Response) return updated

  notifyPurchaseOrderStatusChange({
    purchaseOrder: updated,
    type: 'purchase_order_completed',
    recipientCompanyId: updated.receiving_company_id,
  }).catch((error) => {
    console.error('Failed to dispatch purchase_order_completed notification:', error, {
      purchaseOrderId: updated.id,
    })
  })

  return statusActionSuccessResponse(updated)
}
