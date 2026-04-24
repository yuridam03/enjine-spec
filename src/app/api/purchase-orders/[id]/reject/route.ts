import { NextRequest, NextResponse } from 'next/server'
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

  const permissionError = ensureTransitionPermission(purchaseOrder, user, 'rejected', 'sent')
  if (permissionError) return permissionError

  if (purchaseOrder.status === 'rejected') {
    return statusActionSuccessResponse(purchaseOrder)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const rejectionReasonValue =
    body && typeof body === 'object' ? (body as Record<string, unknown>).reason : undefined
  const rejectionReason =
    typeof rejectionReasonValue === 'string' ? rejectionReasonValue.trim() : ''

  if (!rejectionReason) {
    return NextResponse.json({ error: 'reason is required' }, { status: 400 })
  }
  if ([...rejectionReason].length > 1000) {
    return NextResponse.json({ error: 'reason must be 1000 characters or less' }, { status: 400 })
  }

  const updated = await updatePurchaseOrderStatus({
    purchaseOrder,
    to: 'rejected',
    changes: {
      rejection_reason: rejectionReason,
    },
    user,
    permissionFrom: 'sent',
  })
  if (updated instanceof Response) return updated

  notifyPurchaseOrderStatusChange({
    purchaseOrder: updated,
    type: 'purchase_order_rejected',
    recipientCompanyId: updated.ordering_company_id,
    reason: rejectionReason,
  }).catch((error) => {
    console.error('Failed to dispatch purchase_order_rejected notification:', error, {
      purchaseOrderId: updated.id,
    })
  })

  postPurchaseOrderSystemMessage({
    purchaseOrder: updated,
    actorUserId: user.user_id,
    eventType: 'rejected',
    rejectionReason,
  }).catch((error) => {
    console.error('Failed to post purchase_order_rejected chat system message:', error, {
      purchaseOrderId: updated.id,
    })
  })

  return statusActionSuccessResponse(updated)
}
