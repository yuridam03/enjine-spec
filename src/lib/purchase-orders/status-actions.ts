import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { purchaseOrderRowToResponse, isValidPurchaseOrderId } from '@/lib/purchase-orders/helpers'
import { canTransition, getRequiredRole } from '@/lib/purchase-orders/status-machine'
import type { Database } from '@/types/database'
import type { PurchaseOrderStatus } from '@/types/domain'

type PurchaseOrderRow = Database['public']['Tables']['purchase_orders']['Row']
type UserRow = Database['public']['Tables']['users']['Row']
type SessionUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>
type PurchaseOrderUser = SessionUser & {
  company_id: UserRow['company_id']
  role: SessionUser['role']
}

export type StatusRouteContext = { params: Promise<{ id: string }> }

async function getLatestPurchaseOrderUser(user: SessionUser) {
  const { data, error } = await createAdminClient()
    .from('users')
    .select('id, company_id, role')
    .eq('id', user.user_id)
    .single()

  if (error || !data) {
    console.error('Failed to fetch latest purchase order user state:', error, {
      userId: user.user_id,
    })
    return NextResponse.json({ error: 'Failed to fetch latest user state' }, { status: 500 })
  }

  return {
    ...user,
    company_id: data.company_id,
    role: data.role as SessionUser['role'],
  } satisfies PurchaseOrderUser
}

export async function requirePurchaseOrderUser() {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  const latestUser = await getLatestPurchaseOrderUser(user)
  if (latestUser instanceof Response) {
    return latestUser
  }
  if (!latestUser.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }
  return latestUser
}

export async function getPurchaseOrderForAction(id: string) {
  if (!isValidPurchaseOrderId(id)) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }

  const { data, error } = await createAdminClient()
    .from('purchase_orders')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }

  return data as PurchaseOrderRow
}

export function ensureTransitionPermission(
  purchaseOrder: PurchaseOrderRow,
  user: NonNullable<PurchaseOrderUser>,
  to: PurchaseOrderStatus,
  permissionFrom: PurchaseOrderStatus = purchaseOrder.status as PurchaseOrderStatus
) {
  if (
    purchaseOrder.status !== to &&
    !canTransition(purchaseOrder.status as PurchaseOrderStatus, to)
  ) {
    return NextResponse.json({ error: 'Invalid purchase order status transition' }, { status: 403 })
  }

  const required = getRequiredRole({ from: permissionFrom, to })
  const companyId =
    required.side === 'ordering'
      ? purchaseOrder.ordering_company_id
      : purchaseOrder.receiving_company_id

  if (user.company_id !== companyId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (required.role && user.role !== required.role) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  return null
}

export async function updatePurchaseOrderStatus(params: {
  purchaseOrder: PurchaseOrderRow
  to: PurchaseOrderStatus
  changes?: Record<string, unknown>
  user: NonNullable<PurchaseOrderUser>
  permissionFrom: PurchaseOrderStatus
}) {
  const { data, error } = await createAdminClient()
    .from('purchase_orders')
    .update({
      ...(params.changes ?? {}),
      status: params.to,
    })
    .eq('id', params.purchaseOrder.id)
    .eq('status', params.purchaseOrder.status)
    .select()
    .single()

  if (error) {
    console.error('Failed to update purchase order status:', error, {
      id: params.purchaseOrder.id,
      from: params.purchaseOrder.status,
      to: params.to,
    })
    return NextResponse.json({ error: 'Failed to update purchase order status' }, { status: 500 })
  }

  if (!data) {
    const latest = await getPurchaseOrderForAction(params.purchaseOrder.id)
    if (
      !(latest instanceof Response) &&
      latest.status === params.to &&
      !ensureTransitionPermission(latest, params.user, params.to, params.permissionFrom)
    ) {
      return latest
    }
    return NextResponse.json({ error: 'Purchase order status changed by another user' }, { status: 409 })
  }

  return data as PurchaseOrderRow
}

export function statusActionSuccessResponse(purchaseOrder: PurchaseOrderRow) {
  return NextResponse.json({
    purchaseOrder: purchaseOrderRowToResponse(purchaseOrder),
  })
}
