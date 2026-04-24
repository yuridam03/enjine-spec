import { describe, it, expect } from 'vitest'

/**
 * Test the middleware routing logic for public listing routes.
 * We extract and test the isPublicRoute logic directly.
 */

// Replicate the isPublicRoute logic from middleware
function isPublicRoute(pathname: string): boolean {
  if (
    pathname === '/' ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/webhooks/') ||
    pathname.startsWith('/_next/') ||
    pathname === '/favicon.ico'
  ) return true

  // Public listing pages
  if (pathname === '/companies' || pathname === '/companies/') return true
  if (pathname === '/projects' || pathname === '/projects/') return true

  // Public SEO pages
  if (/^\/companies\/cmp_[A-Za-z0-9]{22}\/?$/.test(pathname)) return true
  if (/^\/projects\/prj_[A-Za-z0-9]{22}\/?$/.test(pathname)) return true

  return false
}

const PROTECTED_ROUTES = [
  '/dashboard', '/company', '/projects', '/messages',
  '/notifications', '/profile', '/search', '/settings',
]

function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}

describe('Public listing route middleware logic', () => {
  describe('/companies listing', () => {
    it('/companies is public', () => {
      expect(isPublicRoute('/companies')).toBe(true)
    })

    it('/companies/ is public', () => {
      expect(isPublicRoute('/companies/')).toBe(true)
    })
  })

  describe('/projects listing', () => {
    it('/projects is public (isPublicRoute checked before isProtectedRoute)', () => {
      expect(isPublicRoute('/projects')).toBe(true)
    })

    it('/projects/ is public', () => {
      expect(isPublicRoute('/projects/')).toBe(true)
    })
  })

  describe('protected sub-routes remain protected', () => {
    it('/projects/new is NOT public', () => {
      expect(isPublicRoute('/projects/new')).toBe(false)
    })

    it('/projects/new IS protected', () => {
      expect(isProtectedRoute('/projects/new')).toBe(true)
    })

    it('/projects/search is NOT public', () => {
      expect(isPublicRoute('/projects/search')).toBe(false)
    })

    it('/projects/search IS protected', () => {
      expect(isProtectedRoute('/projects/search')).toBe(true)
    })
  })

  describe('detail pages remain public', () => {
    it('/companies/cmp_xxx is public', () => {
      expect(isPublicRoute('/companies/cmp_7Ks9mRtXvL2nQpW4jH6bYa')).toBe(true)
    })

    it('/projects/prj_xxx is public', () => {
      expect(isPublicRoute('/projects/prj_7Ks9mRtXvL2nQpW4jH6bYa')).toBe(true)
    })
  })
})
