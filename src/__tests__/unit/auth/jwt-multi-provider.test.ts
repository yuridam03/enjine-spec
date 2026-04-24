/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SignJWT, jwtVerify } from 'jose'

describe('JWT Multi-Provider Auth', () => {
  const TEST_SECRET = 'test-secret-key-that-is-at-least-32-chars-long!'

  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', TEST_SECRET)
  })

  describe('signJWT with auth_provider', () => {
    it('should include auth_provider in the token', async () => {
      const { signJWT } = await import('@/lib/auth/jwt')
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
      const secret = new TextEncoder().encode(TEST_SECRET)
      const { payload: decoded } = await jwtVerify(token, secret)

      expect(decoded.auth_provider).toBe('line')
    })

    it('should accept google as auth_provider', async () => {
      const { signJWT } = await import('@/lib/auth/jwt')
      const payload = {
        user_id: 'usr_SEED000000000000000001',
        company_id: null,
        auth_provider: 'google' as const,
        line_user_id: null,
        role: 'member' as const,
        phone_verified: false,
        phone_verified_at: null,
      }

      const token = await signJWT(payload)
      const secret = new TextEncoder().encode(TEST_SECRET)
      const { payload: decoded } = await jwtVerify(token, secret)

      expect(decoded.auth_provider).toBe('google')
      expect(decoded.line_user_id).toBeNull()
    })

    it('should accept apple as auth_provider', async () => {
      const { signJWT } = await import('@/lib/auth/jwt')
      const payload = {
        user_id: 'usr_SEED000000000000000001',
        company_id: null,
        auth_provider: 'apple' as const,
        line_user_id: null,
        role: 'member' as const,
        phone_verified: false,
        phone_verified_at: null,
      }

      const token = await signJWT(payload)
      const secret = new TextEncoder().encode(TEST_SECRET)
      const { payload: decoded } = await jwtVerify(token, secret)

      expect(decoded.auth_provider).toBe('apple')
    })

    it('should allow null line_user_id for non-LINE providers', async () => {
      const { signJWT, verifyJWT } = await import('@/lib/auth/jwt')
      const payload = {
        user_id: 'usr_SEED000000000000000001',
        company_id: null,
        auth_provider: 'google' as const,
        line_user_id: null,
        role: 'member' as const,
        phone_verified: false,
        phone_verified_at: null,
      }

      const token = await signJWT(payload)
      const result = await verifyJWT(token)

      expect(result).not.toBeNull()
      expect(result!.line_user_id).toBeNull()
      expect(result!.auth_provider).toBe('google')
    })
  })

  describe('verifyJWT backward compatibility', () => {
    it('should default auth_provider to line for legacy JWTs without it', async () => {
      const { verifyJWT } = await import('@/lib/auth/jwt')
      const secret = new TextEncoder().encode(TEST_SECRET)

      // Create a legacy JWT without auth_provider
      const token = await new SignJWT({
        user_id: 'usr_SEED000000000000000001',
        company_id: 'cmp_SEED000000000000000001',
        line_user_id: 'U1234567890abcdef',
        role: 'member',
        phone_verified: true,
        phone_verified_at: 1710000000000,
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('7d')
        .sign(secret)

      const result = await verifyJWT(token)

      expect(result).not.toBeNull()
      expect(result!.auth_provider).toBe('line')
    })
  })
})
