/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock next/headers
vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}))

describe('Admin Session Module', () => {
  const TEST_SECRET = 'admin-test-secret-key-that-is-at-least-32-chars!'

  beforeEach(() => {
    vi.stubEnv('ADMIN_JWT_SECRET', TEST_SECRET)
    vi.resetModules()
  })

  describe('getCurrentAdmin', () => {
    it('should return null when no admin cookie exists', async () => {
      const { cookies } = await import('next/headers')
      vi.mocked(cookies).mockResolvedValue({
        get: vi.fn().mockReturnValue(undefined),
      } as never)

      const { getCurrentAdmin } = await import('@/lib/auth/admin-session')
      const result = await getCurrentAdmin()
      expect(result).toBeNull()
    })

    it('should return AdminJWTPayload when valid admin cookie exists', async () => {
      const { signAdminJWT } = await import('@/lib/auth/admin-jwt')
      const token = await signAdminJWT({
        admin_id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        display_name: '管理者テスト',
        admin_role: 'super_admin',
      })

      const { cookies } = await import('next/headers')
      vi.mocked(cookies).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: token }),
      } as never)

      const { getCurrentAdmin } = await import('@/lib/auth/admin-session')
      const result = await getCurrentAdmin()

      expect(result).not.toBeNull()
      expect(result!.admin_id).toBe('adm_SEED000000000000000001')
      expect(result!.email).toBe('admin@enjine.local')
      expect(result!.display_name).toBe('管理者テスト')
      expect(result!.admin_role).toBe('super_admin')
    })

    it('should return null when admin cookie has invalid token', async () => {
      const { cookies } = await import('next/headers')
      vi.mocked(cookies).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'invalid-token' }),
      } as never)

      const { getCurrentAdmin } = await import('@/lib/auth/admin-session')
      const result = await getCurrentAdmin()
      expect(result).toBeNull()
    })
  })

  describe('requireAdmin', () => {
    it('should throw Error when not authenticated', async () => {
      const { cookies } = await import('next/headers')
      vi.mocked(cookies).mockResolvedValue({
        get: vi.fn().mockReturnValue(undefined),
      } as never)

      const { requireAdmin } = await import('@/lib/auth/admin-session')
      await expect(requireAdmin()).rejects.toThrow('Unauthorized')
    })

    it('should return AdminJWTPayload when authenticated', async () => {
      const { signAdminJWT } = await import('@/lib/auth/admin-jwt')
      const token = await signAdminJWT({
        admin_id: 'adm_SEED000000000000000001',
        email: 'admin@enjine.local',
        display_name: '管理者テスト',
        admin_role: 'operator',
      })

      const { cookies } = await import('next/headers')
      vi.mocked(cookies).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: token }),
      } as never)

      const { requireAdmin } = await import('@/lib/auth/admin-session')
      const result = await requireAdmin()

      expect(result.admin_id).toBe('adm_SEED000000000000000001')
      expect(result.display_name).toBe('管理者テスト')
      expect(result.admin_role).toBe('operator')
    })
  })
})
