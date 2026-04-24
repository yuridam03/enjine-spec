import { NextRequest } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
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

  const permissionError = ensureTransitionPermission(purchaseOrder, user, 'draft', 'rejected')
  if (permissionError) return permissionError

  if (purchaseOrder.status === 'draft') {
    return statusActionSuccessResponse(purchaseOrder)
  }

  const updated = await updatePurchaseOrderStatus({
    purchaseOrder,
    to: 'draft',
    user,
    permissionFrom: 'rejected',
  })
  if (updated instanceof Response) return updated

  return statusActionSuccessResponse(updated)
}
