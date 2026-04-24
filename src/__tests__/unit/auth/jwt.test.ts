/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SignJWT, jwtVerify } from 'jose'

describe('JWT Module', () => {
  const TEST_SECRET = 'test-secret-key-that-is-at-least-32-chars-long!'

  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', TEST_SECRET)
  })

  describe('signJWT', () => {
    it('should generate a valid JWT token', async () => {
      const { signJWT } = await import('@/lib/auth/jwt')
      const payload = {
        user_id: 'usr_SEED000000000000000001',
        company_id: 'cmp_SEED000000000000000001',
        auth_provider: 'line' as const,
        line_user_id: 'U1234567890abcdef',
        role: 'member' as const,
        phone_verified: false,
        phone_verified_at: null,
      }

      const token = await signJWT(payload)
      expect(token).toBeTypeOf('string')
      expect(token.split('.')).toHaveLength(3) // JWT format: header.payload.signature
    })

    it('should include all payload fields in the token', async () => {
      const { signJWT } = await import('@/lib/auth/jwt')
      const payload = {
        user_id: 'usr_SEED000000000000000001',
        company_id: 'cmp_SEED000000000000000001',
        auth_provider: 'line' as const,
        line_user_id: 'U1234567890abcdef',
        role: 'admin' as const,
        phone_verified: true,
        phone_verified_at: 1710000000000,
      }

      const token = await signJWT(payload)
      const secret = new TextEncoder().encode(TEST_SECRET)
      const { payload: decoded } = await jwtVerify(token, secret)

      expect(decoded.user_id).toBe(payload.user_id)
      expect(decoded.company_id).toBe(payload.company_id)
      expect(decoded.line_user_id).toBe(payload.line_user_id)
      expect(decoded.role).toBe(payload.role)
      expect(decoded.phone_verified).toBe(payload.phone_verified)
    })

    it('should set iat and exp claims', async () => {
      const { signJWT } = await import('@/lib/auth/jwt')
      const payload = {
        user_id: 'usr_SEED000000000000000001',
        company_id: null,
        auth_provider: 'line' as const,
        line_user_id: 'U1234567890abcdef',
        role: 'member' as const,
        phone_verified: false,
        phone_verified_at: null,
      }

      const token = await signJWT(payload)
      const secret = new TextEncoder().encode(TEST_SECRET)
      const { payload: decoded } = await jwtVerify(token, secret)

      expect(decoded.iat).toBeTypeOf('number')
      expect(decoded.exp).toBeTypeOf('number')
      // exp should be ~7 days after iat
      const diff = (decoded.exp as number) - (decoded.iat as number)
      expect(diff).toBe(60 * 60 * 24 * 7)
    })
  })

  describe('verifyJWT', () => {
    it('should verify a valid JWT and return payload', async () => {
      const { signJWT, verifyJWT } = await import('@/lib/auth/jwt')
      const payload = {
        user_id: 'usr_SEED000000000000000001',
        company_id: 'cmp_SEED000000000000000001',
        auth_provider: 'line' as const,
        line_user_id: 'U1234567890abcdef',
        role: 'member' as const,
        phone_verified: true,
        phone_verified_at: 1710000000000,
      }

      const token = await signJWT(payload)
      const result = await verifyJWT(token)

      expect(result).not.toBeNull()
      expect(result!.user_id).toBe(payload.user_id)
      expect(result!.company_id).toBe(payload.company_id)
      expect(result!.line_user_id).toBe(payload.line_user_id)
      expect(result!.role).toBe(payload.role)
      expect(result!.phone_verified).toBe(payload.phone_verified)
    })

    it('should return null for an expired JWT', async () => {
      const { verifyJWT } = await import('@/lib/auth/jwt')
      const secret = new TextEncoder().encode(TEST_SECRET)

      // Create an already-expired token
      const token = await new SignJWT({
        user_id: 'usr_SEED000000000000000001',
        company_id: null,
        line_user_id: 'U1234567890abcdef',
        role: 'member',
        phone_verified: false,
        phone_verified_at: null,
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
        .sign(secret)

      const result = await verifyJWT(token)
      expect(result).toBeNull()
    })

    it('should return null for a tampered JWT (wrong secret)', async () => {
      const { verifyJWT } = await import('@/lib/auth/jwt')
      const wrongSecret = new TextEncoder().encode('wrong-secret-key-that-is-at-least-32-chars!')

      const token = await new SignJWT({
        user_id: 'usr_SEED000000000000000001',
        company_id: null,
        line_user_id: 'U1234567890abcdef',
        role: 'member',
        phone_verified: false,
        phone_verified_at: null,
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('7d')
        .sign(wrongSecret)

      const result = await verifyJWT(token)
      expect(result).toBeNull()
    })

    it('should return null for malformed token', async () => {
      const { verifyJWT } = await import('@/lib/auth/jwt')
      const result = await verifyJWT('not-a-valid-jwt')
      expect(result).toBeNull()
    })

    it('should handle null company_id', async () => {
      const { signJWT, verifyJWT } = await import('@/lib/auth/jwt')
      const payload = {
        user_id: 'usr_SEED000000000000000001',
        company_id: null,
        auth_provider: 'line' as const,
        line_user_id: 'U1234567890abcdef',
        role: 'member' as const,
        phone_verified: false,
        phone_verified_at: null,
      }

      const token = await signJWT(payload)
      const result = await verifyJWT(token)

      expect(result).not.toBeNull()
      expect(result!.company_id).toBeNull()
    })
  })

  describe('constants', () => {
    it('should export JWT_COOKIE_NAME', async () => {
      const { JWT_COOKIE_NAME } = await import('@/lib/auth/jwt')
      expect(JWT_COOKIE_NAME).toBe('enjine_session')
    })

    it('should export JWT_MAX_AGE as 7 days in seconds', async () => {
      const { JWT_MAX_AGE } = await import('@/lib/auth/jwt')
      expect(JWT_MAX_AGE).toBe(60 * 60 * 24 * 7)
    })

    it('should export cookieOptions with correct properties', async () => {
      const { cookieOptions } = await import('@/lib/auth/jwt')
      expect(cookieOptions.httpOnly).toBe(true)
      expect(cookieOptions.sameSite).toBe('lax')
      expect(cookieOptions.path).toBe('/')
    })
  })
})
