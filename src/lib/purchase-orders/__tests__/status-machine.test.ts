import { describe, expect, it } from 'vitest'
import { canTransition, getRequiredRole } from '@/lib/purchase-orders/status-machine'
import type { PurchaseOrderStatus } from '@/types/domain'

describe('canTransition', () => {
  const allowed: Array<[PurchaseOrderStatus, PurchaseOrderStatus]> = [
    ['draft', 'sent'],
    ['sent', 'approved'],
    ['sent', 'rejected'],
    ['rejected', 'draft'],
    ['approved', 'completed'],
    ['draft', 'cancelled'],
    ['sent', 'cancelled'],
    ['approved', 'cancelled'],
  ]

  it.each(allowed)('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true)
  })

  const disallowed: Array<[PurchaseOrderStatus, PurchaseOrderStatus]> = [
    ['completed', 'draft'],
    ['cancelled', 'sent'],
    ['rejected', 'approved'],
    ['draft', 'approved'],
    ['approved', 'rejected'],
    ['sent', 'completed'],
  ]

  it.each(disallowed)('rejects %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false)
  })
})

describe('getRequiredRole', () => {
  it('requires ordering user for send and revert without admin role', () => {
    expect(getRequiredRole({ from: 'draft', to: 'sent' })).toEqual({ side: 'ordering' })
    expect(getRequiredRole({ from: 'rejected', to: 'draft' })).toEqual({ side: 'ordering' })
  })

  it('requires receiving admin for approve and reject', () => {
    expect(getRequiredRole({ from: 'sent', to: 'approved' })).toEqual({
      side: 'receiving',
      role: 'admin',
    })
    expect(getRequiredRole({ from: 'sent', to: 'rejected' })).toEqual({
      side: 'receiving',
      role: 'admin',
    })
  })

  it('requires ordering admin for complete and cancel', () => {
    expect(getRequiredRole({ from: 'approved', to: 'completed' })).toEqual({
      side: 'ordering',
      role: 'admin',
    })
    expect(getRequiredRole({ from: 'draft', to: 'cancelled' })).toEqual({
      side: 'ordering',
      role: 'admin',
    })
  })
})
