export type AdminRouteDefinition = {
  href: string
  sidebarLabel: string
  headerTitle: string
  sectionTitle?: string
  sectionDescription?: string
}

export const ADMIN_ROUTE_DEFINITIONS: AdminRouteDefinition[] = [
  {
    href: '/admin',
    sidebarLabel: 'ダッシュボード',
    headerTitle: 'ダッシュボード',
    sectionTitle: '審査待ちサマリー',
    sectionDescription: '現在対応が必要な審査・登録状況です。',
  },
  {
    href: '/admin/companies',
    sidebarLabel: '企業管理',
    headerTitle: '企業管理',
  },
  {
    href: '/admin/chat-room-reports',
    sidebarLabel: 'トーク通報',
    headerTitle: 'トークルーム通報',
  },
  {
    href: '/admin/company-profile-revisions',
    sidebarLabel: '会社情報修正',
    headerTitle: '会社情報修正',
  },
  {
    href: '/admin/antisocial-checks',
    sidebarLabel: '反社チェック',
    headerTitle: '反社チェック管理',
  },
  {
    href: '/admin/badge-applications',
    sidebarLabel: 'バッジ審査',
    headerTitle: 'バッジ申請管理',
  },
  {
    href: '/admin/projects',
    sidebarLabel: '案件管理',
    headerTitle: '案件管理',
  },
  {
    href: '/admin/attribution',
    sidebarLabel: '流入分析',
    headerTitle: '流入分析',
    sectionTitle: '流入分析',
    sectionDescription: '主要指標、媒体別の内訳、ユーザーの流れ、エクスポートを1画面で確認できます。',
  },
  {
    href: '/admin/job-postings',
    sidebarLabel: '求人管理',
    headerTitle: '求人管理',
  },
]

function requireAdminRoute(href: string): AdminRouteDefinition {
  const route = ADMIN_ROUTE_DEFINITIONS.find((definition) => definition.href === href)
  if (!route) {
    throw new Error(`Missing admin route definition: ${href}`)
  }
  return route
}

export const ADMIN_DASHBOARD_ROUTE = requireAdminRoute('/admin')
export const ADMIN_ATTRIBUTION_ROUTE = requireAdminRoute('/admin/attribution')

export function getAdminRouteDefinition(pathname: string): AdminRouteDefinition | undefined {
  return ADMIN_ROUTE_DEFINITIONS.find(
    ({ href }) => pathname === href || (href !== '/admin' && pathname.startsWith(href)),
  )
}

export function getAdminHeaderTitle(pathname: string): string {
  return getAdminRouteDefinition(pathname)?.headerTitle ?? '管理画面'
}
