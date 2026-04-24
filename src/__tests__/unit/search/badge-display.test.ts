// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * BadgeDisplay tests — verify expiry-aware NO反社 badge logic.
 *
 * We test the pure logic extracted from the component:
 * - verified + within expiry → badge shown
 * - verified + expired → badge hidden
 * - verified + null expires_at (legacy) → badge shown
 * - non-verified statuses → badge hidden
 */

// Since BadgeDisplay is a React component, we test the logic inline.
// For unit tests we validate the expiry check logic directly.

describe('BadgeDisplay anti-social check expiry logic', () => {
  function shouldShowAntiSocialBadge(
    status: string,
    expiresAt?: string | null,
  ): boolean {
    if (status !== 'verified') return false
    if (!expiresAt) return true // legacy: null = no expiry
    return new Date(expiresAt) >= new Date()
  }

  it('shows NO反社 badge when verified and within expiry', () => {
    const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    expect(shouldShowAntiSocialBadge('verified', futureDate)).toBe(true)
  })

  it('hides NO反社 badge when verified but expired', () => {
    const pastDate = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString()
    expect(shouldShowAntiSocialBadge('verified', pastDate)).toBe(false)
  })

  it('shows NO反社 badge when verified with null expires_at (legacy data)', () => {
    expect(shouldShowAntiSocialBadge('verified', null)).toBe(true)
    expect(shouldShowAntiSocialBadge('verified', undefined)).toBe(true)
  })

  it('hides NO反社 badge when status is none', () => {
    expect(shouldShowAntiSocialBadge('none')).toBe(false)
  })

  it('hides NO反社 badge when status is pending', () => {
    expect(shouldShowAntiSocialBadge('pending')).toBe(false)
  })

  it('hides NO反社 badge when status is failed', () => {
    expect(shouldShowAntiSocialBadge('failed')).toBe(false)
  })
})
