import { describe, expect, it } from 'vitest'
import { getNotificationLink } from './helpers'

describe('getNotificationLink', () => {
  it('routes new_application to project applications and falls back to the project list', () => {
    expect(getNotificationLink('new_application', 'prj_123')).toBe('/projects/prj_123/applications')
    expect(getNotificationLink('new_application', null)).toBe('/projects')
  })

  it('routes purchase order notification types to the purchase order detail page with a list fallback', () => {
    expect(getNotificationLink('purchase_order_sent', 'po_123')).toBe('/purchase-orders/po_123')
    expect(getNotificationLink('purchase_order_approved', 'po_456')).toBe(
      '/purchase-orders/po_456'
    )
    expect(getNotificationLink('purchase_order_rejected', 'po_789')).toBe(
      '/purchase-orders/po_789'
    )
    expect(getNotificationLink('purchase_order_cancelled', null)).toBe('/purchase-orders')
  })

  it('routes badge_application_submitted to admin badge applications', () => {
    expect(getNotificationLink('badge_application_submitted', 'bapp_123')).toBe(
      '/admin/badge-applications'
    )
  })

  it('routes company badge notification types to company badges', () => {
    expect(getNotificationLink('badge_application_approved', 'bapp_456')).toBe('/company/badges')
    expect(getNotificationLink('badge_application_rejected', 'bapp_789')).toBe('/company/badges')
    expect(getNotificationLink('badge_expiring', 'cbdg_001')).toBe('/company/badges')
  })
})
