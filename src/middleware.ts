import { NextRequest, NextResponse } from 'next/server'
import { verifyJWT, JWT_COOKIE_NAME } from '@/lib/auth/jwt'
import { verifyAdminJWT, ADMIN_JWT_COOKIE_NAME } from '@/lib/auth/admin-jwt'
import { isPublicSeoRoute } from '@/lib/routes'

const PROTECTED_ROUTES = [
  '/dashboard',
  '/company',
  '/projects',
  '/messages',
  '/notifications',
  '/profile',
  '/search',
  '/settings',
]

const AUTH_ROUTES = ['/auth/login']

const REGISTRATION_ROUTES = ['/auth/register', '/auth/reverify']

function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}

function isAuthRoute(pathname: string): boolean {
  return AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}

function isRegistrationRoute(pathname: string): boolean {
  return REGISTRATION_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}

function isPublicRoute(pathname: string): boolean {
  if (
    pathname === '/' ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/webhooks/') ||
    pathname.startsWith('/_next/') ||
    pathname === '/favicon.ico'
  ) return true

  // Public listing pages (exact match only — /projects/new etc. stay protected)
  if (pathname === '/companies' || pathname === '/companies/') return true
  if (pathname === '/projects' || pathname === '/projects/') return true

  // Public SEO pages: company/project detail pages with valid prefix ID patterns
  return isPublicSeoRoute(pathname)
}

function redirectTo(path: string, request: NextRequest): NextResponse {
  const url = request.nextUrl.clone()
  url.pathname = path
  url.search = ''
  return NextResponse.redirect(url)
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Public routes: skip auth
  if (isPublicRoute(pathname)) {
    return NextResponse.next()
  }

  // --- Admin routes (check before user routes) ---
  if (pathname.startsWith('/api/admin/auth/')) {
    // Admin auth APIs are public (login, logout)
    return NextResponse.next()
  }

  if (pathname.startsWith('/api/admin/')) {
    // All other admin APIs require admin JWT
    const adminToken = request.cookies.get(ADMIN_JWT_COOKIE_NAME)?.value
    const admin = adminToken ? await verifyAdminJWT(adminToken) : null
    if (!admin) {
      return NextResponse.json({ error: '管理者認証が必要です' }, { status: 401 })
    }
    const headers = new Headers(request.headers)
    headers.delete('x-admin-login-route')
    headers.set('x-admin-id', admin.admin_id)
    headers.set('x-admin-email', admin.email)
    return NextResponse.next({ request: { headers } })
  }

  if (pathname === '/admin/login') {
    // Admin login page should bypass the protected admin layout.
    const adminToken = request.cookies.get(ADMIN_JWT_COOKIE_NAME)?.value
    const admin = adminToken ? await verifyAdminJWT(adminToken) : null
    if (admin) return redirectTo('/admin', request)
    const headers = new Headers(request.headers)
    headers.set('x-admin-route', '1')
    headers.set('x-admin-login-route', '1')
    return NextResponse.next({ request: { headers } })
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    // Admin protected routes: require admin JWT
    const adminToken = request.cookies.get(ADMIN_JWT_COOKIE_NAME)?.value
    const admin = adminToken ? await verifyAdminJWT(adminToken) : null
    if (!admin) return redirectTo('/admin/login', request)

    // Inject admin info into headers
    const headers = new Headers(request.headers)
    headers.delete('x-admin-login-route')
    headers.set('x-admin-route', '1')
    headers.set('x-admin-id', admin.admin_id)
    headers.set('x-admin-email', admin.email)
    return NextResponse.next({ request: { headers } })
  }

  // --- User routes ---

  // Get JWT
  const token = request.cookies.get(JWT_COOKIE_NAME)?.value
  const user = token ? await verifyJWT(token) : null

  // Protected routes
  if (isProtectedRoute(pathname)) {
    if (!user) return redirectTo('/auth/login', request)
    if (!user.phone_verified) {
      return redirectTo('/auth/register', request)
    }

    // /search は企業所属不要（Task 18 設計判断: 企業未所属ユーザーにも検索を許可）
    const isSearchRoute = pathname === '/search' || pathname.startsWith('/search/')
    if (!isSearchRoute && !user.company_id) {
      return redirectTo('/auth/register', request)
    }

    // Inject user info into headers for API Routes
    const headers = new Headers(request.headers)
    headers.set('x-user-id', user.user_id)
    if (user.company_id) {
      headers.set('x-company-id', user.company_id)
    }
    return NextResponse.next({ request: { headers } })
  }

  // Auth routes: redirect authenticated users to dashboard
  if (isAuthRoute(pathname)) {
    if (user) {
      if (user.phone_verified && user.company_id) {
        return redirectTo('/dashboard', request)
      }
      return redirectTo('/auth/register', request)
    }
    return NextResponse.next()
  }

  // Registration routes: only accessible if authenticated but not fully registered
  if (isRegistrationRoute(pathname)) {
    if (!user) {
      return redirectTo('/auth/login', request)
    }
    if (user.phone_verified && user.company_id) {
      return redirectTo('/dashboard', request)
    }
    return NextResponse.next()
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
