/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { calculateReferralBadge } from '@/lib/companies/referral-service'

describe('calculateReferralBadge', () => {
  it('returns null for count 0', () => {
    expect(calculateReferralBadge(0)).toBeNull()
  })

  it('returns null for count 1', () => {
    expect(calculateReferralBadge(1)).toBeNull()
  })

  it('returns null for count 2', () => {
    expect(calculateReferralBadge(2)).toBeNull()
  })

  it('returns bronze for count 3', () => {
    expect(calculateReferralBadge(3)).toBe('bronze')
  })

  it('returns bronze for count 9', () => {
    expect(calculateReferralBadge(9)).toBe('bronze')
  })

  it('returns silver for count 10', () => {
    expect(calculateReferralBadge(10)).toBe('silver')
  })

  it('returns silver for count 29', () => {
    expect(calculateReferralBadge(29)).toBe('silver')
  })

  it('returns gold for count 30', () => {
    expect(calculateReferralBadge(30)).toBe('gold')
  })

  it('returns gold for count 100', () => {
    expect(calculateReferralBadge(100)).toBe('gold')
  })
})
