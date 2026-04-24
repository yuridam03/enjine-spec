// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { generateReferralCode } from '@/lib/companies/referral-code'

const VALID_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

describe('generateReferralCode', () => {
  it('generates an 8-character code', () => {
    const code = generateReferralCode()
    expect(code).toHaveLength(8)
  })

  it('uses only allowed characters (excludes 0/O/1/I/L)', () => {
    for (let i = 0; i < 100; i++) {
      const code = generateReferralCode()
      for (const char of code) {
        expect(VALID_CHARS).toContain(char)
      }
    }
  })

  it('does not contain excluded characters', () => {
    const excluded = ['0', 'O', '1', 'I', 'L']
    for (let i = 0; i < 100; i++) {
      const code = generateReferralCode()
      for (const char of excluded) {
        expect(code).not.toContain(char)
      }
    }
  })

  it('generates unique codes across multiple calls', () => {
    const codes = new Set<string>()
    for (let i = 0; i < 1000; i++) {
      codes.add(generateReferralCode())
    }
    // With 30^8 possibilities, 1000 codes should all be unique
    expect(codes.size).toBe(1000)
  })
})
