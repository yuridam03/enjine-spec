/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SignJWT, jwtVerify } from 'jose'

describe('Admin JWT Module', () => {
  const TEST_SECRET = 'admin-test-secret-key-that-is-at-least-32-chars!'
  const USER_JWT_SECRET = 'user-jwt-secret-different-from-admin-secret!!'

  beforeEach(() => {
    vi.stubEnv('ADMIN_JWT_SECRET', TEST_SECRET)
    vi.stubEnv('JWT_SECRET', USER_JWT_SECRET)
  })

  describe('signAdminJWT', () => {
    it('should generate a valid JWT token', async () => {
      const { signAdminJWT } = await import('@/lib/auth/admin-jwt')
      const payload = {
        admin_id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        display_name: '管理者テスト',
        admin_role: 'super_admin' as const,
      }

      const token = await signAdminJWT(payload)
      expect(token).toBeTypeOf('string')
      expect(token.split('.')).toHaveLength(3)
    })

    it('should include all payload fields in the token', async () => {
      const { signAdminJWT } = await import('@/lib/auth/admin-jwt')
      const payload = {
        admin_id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        display_name: '管理者テスト',
        admin_role: 'operator' as const,
      }

      const token = await signAdminJWT(payload)
      const secret = new TextEncoder().encode(TEST_SECRET)
      const { payload: decoded } = await jwtVerify(token, secret)

      expect(decoded.admin_id).toBe(payload.admin_id)
      expect(decoded.email).toBe(payload.email)
      expect(decoded.display_name).toBe(payload.display_name)
      expect(decoded.admin_role).toBe(payload.admin_role)
    })

    it('should set iat and exp claims with 24-hour expiry', async () => {
      const { signAdminJWT } = await import('@/lib/auth/admin-jwt')
      const payload = {
        admin_id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        display_name: '管理者テスト',
        admin_role: 'super_admin' as const,
      }

      const token = await signAdminJWT(payload)
      const secret = new TextEncoder().encode(TEST_SECRET)
      const { payload: decoded } = await jwtVerify(token, secret)

      expect(decoded.iat).toBeTypeOf('number')
      expect(decoded.exp).toBeTypeOf('number')
      const diff = (decoded.exp as number) - (decoded.iat as number)
      expect(diff).toBe(60 * 60 * 24) // 24 hours
    })
  })

  describe('verifyAdminJWT', () => {
    it('should verify a valid admin JWT and return payload', async () => {
      const { signAdminJWT, verifyAdminJWT } = await import('@/lib/auth/admin-jwt')
      const payload = {
        admin_id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        display_name: '管理者テスト',
        admin_role: 'super_admin' as const,
      }

      const token = await signAdminJWT(payload)
      const result = await verifyAdminJWT(token)

      expect(result).not.toBeNull()
      expect(result!.admin_id).toBe(payload.admin_id)
      expect(result!.email).toBe(payload.email)
      expect(result!.display_name).toBe(payload.display_name)
      expect(result!.admin_role).toBe(payload.admin_role)
    })

    it('should return null for an expired JWT', async () => {
      const { verifyAdminJWT } = await import('@/lib/auth/admin-jwt')
      const secret = new TextEncoder().encode(TEST_SECRET)

      const token = await new SignJWT({
        admin_id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        display_name: '管理者テスト',
        admin_role: 'super_admin',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
        .sign(secret)

      const result = await verifyAdminJWT(token)
      expect(result).toBeNull()
    })

    it('should return null for a tampered JWT (wrong secret)', async () => {
      const { verifyAdminJWT } = await import('@/lib/auth/admin-jwt')
      const wrongSecret = new TextEncoder().encode('wrong-secret-key-that-is-at-least-32-chars!')

      const token = await new SignJWT({
        admin_id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        display_name: '管理者テスト',
        admin_role: 'super_admin',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('24h')
        .sign(wrongSecret)

      const result = await verifyAdminJWT(token)
      expect(result).toBeNull()
    })

    it('should return null for a user JWT (different secret)', async () => {
      const { verifyAdminJWT } = await import('@/lib/auth/admin-jwt')
      const userSecret = new TextEncoder().encode(USER_JWT_SECRET)

      const token = await new SignJWT({
        user_id: 'usr_SEED000000000000000001',
        company_id: 'cmp_SEED000000000000000001',
        line_user_id: 'U1234567890abcdef',
        role: 'member',
        phone_verified: true,
        phone_verified_at: null,
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('7d')
        .sign(userSecret)

      const result = await verifyAdminJWT(token)
      expect(result).toBeNull()
    })

    it('should return null for malformed token', async () => {
      const { verifyAdminJWT } = await import('@/lib/auth/admin-jwt')
      const result = await verifyAdminJWT('not-a-valid-jwt')
      expect(result).toBeNull()
    })
  })

  describe('constants', () => {
    it('should export ADMIN_JWT_COOKIE_NAME', async () => {
      const { ADMIN_JWT_COOKIE_NAME } = await import('@/lib/auth/admin-jwt')
      expect(ADMIN_JWT_COOKIE_NAME).toBe('enjine_admin_session')
    })

    it('should export ADMIN_JWT_MAX_AGE as 24 hours in seconds', async () => {
      const { ADMIN_JWT_MAX_AGE } = await import('@/lib/auth/admin-jwt')
      expect(ADMIN_JWT_MAX_AGE).toBe(60 * 60 * 24)
    })

    it('should export adminCookieOptions with correct properties', async () => {
      const { adminCookieOptions } = await import('@/lib/auth/admin-jwt')
      expect(adminCookieOptions.httpOnly).toBe(true)
      expect(adminCookieOptions.sameSite).toBe('lax')
      expect(adminCookieOptions.path).toBe('/')
    })
  })
})
