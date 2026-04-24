import { describe, expect, it } from 'vitest'

import {
  ADMIN_ATTRIBUTION_ROUTE,
  ADMIN_ROUTE_DEFINITIONS,
  getAdminHeaderTitle,
  getAdminRouteDefinition,
} from '@/lib/admin/navigation'

describe('admin navigation', () => {
  it('keeps attribution route lookup stable after inserting company profile revisions', () => {
    expect(ADMIN_ATTRIBUTION_ROUTE.href).toBe('/admin/attribution')
    expect(ADMIN_ATTRIBUTION_ROUTE.sidebarLabel).toBe('流入分析')
  })

  it('resolves the company profile revisions route and nested detail pages', () => {
    const route = getAdminRouteDefinition('/admin/company-profile-revisions/cpr_test')

    expect(route).toMatchObject({
      href: '/admin/company-profile-revisions',
      sidebarLabel: '会社情報修正',
      headerTitle: '会社情報修正',
    })
    expect(getAdminHeaderTitle('/admin/company-profile-revisions/cpr_test')).toBe(
      '会社情報修正',
    )
  })

  it('includes the new route exactly once in the sidebar definitions', () => {
    expect(
      ADMIN_ROUTE_DEFINITIONS.filter(
        (definition) => definition.href === '/admin/company-profile-revisions',
      ),
    ).toHaveLength(1)
  })
})
