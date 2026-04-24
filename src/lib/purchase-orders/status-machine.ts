import type { PurchaseOrderStatus, UserRole } from '@/types/domain'

const ALLOWED_TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  draft: ['sent', 'cancelled'],
  sent: ['approved', 'rejected', 'cancelled'],
  approved: ['completed', 'cancelled'],
  rejected: ['draft'],
  completed: [],
  cancelled: [],
}

export function canTransition(from: PurchaseOrderStatus, to: PurchaseOrderStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

export function getRequiredRole(transition: { from: PurchaseOrderStatus; to: PurchaseOrderStatus }): {
  side: 'ordering' | 'receiving'
  role?: UserRole
} {
  if (transition.from === 'draft' && transition.to === 'sent') {
    return { side: 'ordering' }
  }
  if (transition.from === 'rejected' && transition.to === 'draft') {
    return { side: 'ordering' }
  }
  if (transition.from === 'sent' && (transition.to === 'approved' || transition.to === 'rejected')) {
    return { side: 'receiving', role: 'admin' }
  }
  if (
    (transition.from === 'approved' && transition.to === 'completed') ||
    transition.to === 'cancelled'
  ) {
    return { side: 'ordering', role: 'admin' }
  }

  return { side: 'ordering' }
}
