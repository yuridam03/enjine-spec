/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const {
  mockVerifyJWT,
  mockVerifyAdminJWT,
  mockCreateAdminClient,
} = vi.hoisted(() => ({
  mockVerifyJWT: vi.fn().mockResolvedValue(null),
  mockVerifyAdminJWT: vi.fn().mockResolvedValue(null),
  mockCreateAdminClient: vi.fn(),
}))

// Mock dependencies
vi.mock('@/lib/auth/jwt', () => ({
  verifyJWT: mockVerifyJWT,
  JWT_COOKIE_NAME: 'enjine_session',
}))

vi.mock('@/lib/auth/admin-jwt', () => ({
  verifyAdminJWT: mockVerifyAdminJWT,
  ADMIN_JWT_COOKIE_NAME: 'enjine_admin_session',
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: mockCreateAdminClient,
}))

vi.mock('@/lib/routes', () => ({
  isPublicSeoRoute: () => false,
}))

describe('Middleware - Google/Apple auth routes', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')
    mockVerifyJWT.mockResolvedValue(null)
    mockVerifyAdminJWT.mockResolvedValue(null)
    mockCreateAdminClient.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('should allow /api/auth/google/ routes as public', async () => {
    const { middleware } = await import('@/middleware')
    const { NextRequest } = await import('next/server')

    const request = new NextRequest(
      new URL('http://localhost:3000/api/auth/google/callback'),
    )

    const response = await middleware(request)
    // Public routes return NextResponse.next() with status 200
    expect(response.status).toBe(200)
  })

  it('should allow /api/auth/apple/ routes as public', async () => {
    const { middleware } = await import('@/middleware')
    const { NextRequest } = await import('next/server')

    const request = new NextRequest(
      new URL('http://localhost:3000/api/auth/apple/callback'),
    )

    const response = await middleware(request)
    expect(response.status).toBe(200)
  })

  it('should allow /api/auth/google/login as public', async () => {
    const { middleware } = await import('@/middleware')
    const { NextRequest } = await import('next/server')

    const request = new NextRequest(
      new URL('http://localhost:3000/api/auth/google/login'),
    )

    const response = await middleware(request)
    expect(response.status).toBe(200)
  })

  it('should allow /api/auth/apple/login as public', async () => {
    const { middleware } = await import('@/middleware')
    const { NextRequest } = await import('next/server')

    const request = new NextRequest(
      new URL('http://localhost:3000/api/auth/apple/login'),
    )

    const response = await middleware(request)
    expect(response.status).toBe(200)
  })

  it('should still allow existing /api/auth/line/ routes as public', async () => {
    const { middleware } = await import('@/middleware')
    const { NextRequest } = await import('next/server')

    const request = new NextRequest(
      new URL('http://localhost:3000/api/auth/line/callback'),
    )

    const response = await middleware(request)
    expect(response.status).toBe(200)
  })

  it('should redirect fully registered users away from /auth/login using JWT only', async () => {
    mockVerifyJWT.mockResolvedValue({
      user_id: 'user_123',
      company_id: 'cmp_123',
      auth_provider: 'google',
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: Date.now(),
      iat: 0,
      exp: 0,
    })

    const { middleware } = await import('@/middleware')
    const { NextRequest } = await import('next/server')

    const request = new NextRequest(new URL('http://localhost:3000/auth/login'), {
      headers: {
        cookie: 'enjine_session=stale-token',
      },
    })

    const response = await middleware(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard')
    expect(mockCreateAdminClient).not.toHaveBeenCalled()
  })

  it('should allow /search without company membership using JWT only', async () => {
    mockVerifyJWT.mockResolvedValue({
      user_id: 'user_123',
      company_id: null,
      auth_provider: 'google',
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: Date.now(),
      iat: 0,
      exp: 0,
    })

    const { middleware } = await import('@/middleware')
    const { NextRequest } = await import('next/server')

    const request = new NextRequest(new URL('http://localhost:3000/search'), {
      headers: {
        cookie: 'enjine_session=valid-token',
      },
    })

    const response = await middleware(request)

    expect(response.status).toBe(200)
    expect(mockCreateAdminClient).not.toHaveBeenCalled()
  })

  it('should strip a spoofed admin login bypass header on protected admin routes', async () => {
    mockVerifyAdminJWT.mockResolvedValue({
      admin_id: 'adm_123',
      email: 'admin@example.com',
      display_name: '運営 太郎',
      admin_role: 'super_admin',
      iat: 0,
      exp: 0,
    })

    const { middleware } = await import('@/middleware')
    const { NextRequest } = await import('next/server')

    const request = new NextRequest(new URL('http://localhost:3000/admin/projects'), {
      headers: {
        cookie: 'enjine_admin_session=valid-token',
        'x-admin-login-route': '1',
      },
    })

    const response = await middleware(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-request-x-admin-login-route')).toBeNull()
  })
})
