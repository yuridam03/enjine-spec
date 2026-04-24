/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('Stripe Client', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
  })

  describe('getStripeClient', () => {
    it('should return a Stripe instance when STRIPE_SECRET_KEY is set', async () => {
      vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fake_key_for_testing')
      const { getStripeClient } = await import('@/lib/stripe/client')
      const client = getStripeClient()
      expect(client).toBeDefined()
    })

    it('should throw an error when STRIPE_SECRET_KEY is not set', async () => {
      vi.stubEnv('STRIPE_SECRET_KEY', '')
      const { getStripeClient } = await import('@/lib/stripe/client')
      expect(() => getStripeClient()).toThrow('STRIPE_SECRET_KEY is not configured')
    })

    it('should return the same instance on subsequent calls (singleton)', async () => {
      vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fake_key_for_testing')
      const { getStripeClient } = await import('@/lib/stripe/client')
      const client1 = getStripeClient()
      const client2 = getStripeClient()
      expect(client1).toBe(client2)
    })
  })
})
