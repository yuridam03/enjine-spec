/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  normalizePhoneNumber,
  isValidJapanesePhoneNumber,
  generateVerificationCode,
  hashVerificationCode,
  safeCompareCodeHash,
  validatePhoneNumber,
  maskPhoneNumber,
} from '@/lib/auth/phone'

describe('normalizePhoneNumber', () => {
  it('should normalize hyphenated 090 number to E.164', () => {
    expect(normalizePhoneNumber('090-1234-5678')).toBe('+819012345678')
  })

  it('should normalize non-hyphenated 090 number to E.164', () => {
    expect(normalizePhoneNumber('09012345678')).toBe('+819012345678')
  })

  it('should normalize 080 number to E.164', () => {
    expect(normalizePhoneNumber('080-1234-5678')).toBe('+818012345678')
  })

  it('should normalize 070 number to E.164', () => {
    expect(normalizePhoneNumber('070-1234-5678')).toBe('+817012345678')
  })

  it('should pass through already E.164 formatted number', () => {
    expect(normalizePhoneNumber('+819012345678')).toBe('+819012345678')
  })

  it('should handle spaces in number', () => {
    expect(normalizePhoneNumber('090 1234 5678')).toBe('+819012345678')
  })

  it('should throw for landline number (03)', () => {
    expect(() => normalizePhoneNumber('03-1234-5678')).toThrow(
      'Invalid phone number format',
    )
  })

  it('should throw for non-Japanese number', () => {
    expect(() => normalizePhoneNumber('+1234567890')).toThrow(
      'Invalid phone number format',
    )
  })

  it('should throw for empty string', () => {
    expect(() => normalizePhoneNumber('')).toThrow('Invalid phone number format')
  })

  it('should throw for too short number', () => {
    expect(() => normalizePhoneNumber('090-1234')).toThrow(
      'Invalid phone number format',
    )
  })
})

describe('isValidJapanesePhoneNumber', () => {
  it('should accept +8190 number', () => {
    expect(isValidJapanesePhoneNumber('+819012345678')).toBe(true)
  })

  it('should accept +8180 number', () => {
    expect(isValidJapanesePhoneNumber('+818012345678')).toBe(true)
  })

  it('should accept +8170 number', () => {
    expect(isValidJapanesePhoneNumber('+817012345678')).toBe(true)
  })

  it('should reject landline (+813)', () => {
    expect(isValidJapanesePhoneNumber('+81312345678')).toBe(false)
  })

  it('should reject non-Japanese number', () => {
    expect(isValidJapanesePhoneNumber('+11234567890')).toBe(false)
  })

  it('should reject too short number', () => {
    expect(isValidJapanesePhoneNumber('+8190123456')).toBe(false)
  })

  it('should reject too long number', () => {
    expect(isValidJapanesePhoneNumber('+81901234567890')).toBe(false)
  })
})

describe('generateVerificationCode', () => {
  it('should generate a 6-digit string', () => {
    const code = generateVerificationCode()
    expect(code).toMatch(/^\d{6}$/)
  })

  it('should preserve leading zeros', () => {
    // Run multiple times to increase chance of getting a code with leading zero
    const codes = Array.from({ length: 100 }, () => generateVerificationCode())
    // All codes should be exactly 6 characters
    for (const code of codes) {
      expect(code).toHaveLength(6)
    }
  })

  it('should generate different codes on successive calls', () => {
    const codes = new Set(
      Array.from({ length: 20 }, () => generateVerificationCode()),
    )
    // With 20 random draws from 1M possibilities, all should be unique
    expect(codes.size).toBe(20)
  })
})

describe('hashVerificationCode', () => {
  it('should return a hex string', () => {
    const hash = hashVerificationCode('123456')
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('should be deterministic', () => {
    const hash1 = hashVerificationCode('123456')
    const hash2 = hashVerificationCode('123456')
    expect(hash1).toBe(hash2)
  })

  it('should produce different hashes for different codes', () => {
    const hash1 = hashVerificationCode('123456')
    const hash2 = hashVerificationCode('654321')
    expect(hash1).not.toBe(hash2)
  })
})

describe('validatePhoneNumber', () => {
  it('should return valid=true and normalized number for valid hyphenated input', () => {
    const result = validatePhoneNumber('090-1234-5678')
    expect(result.valid).toBe(true)
    expect(result.normalized).toBe('+819012345678')
    expect(result.error).toBeUndefined()
  })

  it('should return valid=true for non-hyphenated input', () => {
    const result = validatePhoneNumber('09012345678')
    expect(result.valid).toBe(true)
    expect(result.normalized).toBe('+819012345678')
  })

  it('should return valid=true for 080 number', () => {
    const result = validatePhoneNumber('080-1111-2222')
    expect(result.valid).toBe(true)
    expect(result.normalized).toBe('+818011112222')
  })

  it('should return valid=true for 070 number', () => {
    const result = validatePhoneNumber('070-1111-2222')
    expect(result.valid).toBe(true)
    expect(result.normalized).toBe('+817011112222')
  })

  it('should return valid=false for empty string', () => {
    const result = validatePhoneNumber('')
    expect(result.valid).toBe(false)
    expect(result.normalized).toBeNull()
    expect(result.error).toBeDefined()
  })

  it('should return valid=false for landline number', () => {
    const result = validatePhoneNumber('03-1234-5678')
    expect(result.valid).toBe(false)
    expect(result.normalized).toBeNull()
  })

  it('should return valid=false for too short number', () => {
    const result = validatePhoneNumber('090-1234')
    expect(result.valid).toBe(false)
    expect(result.normalized).toBeNull()
  })

  it('should return valid=false for letters mixed in', () => {
    const result = validatePhoneNumber('090-abcd-5678')
    expect(result.valid).toBe(false)
    expect(result.normalized).toBeNull()
  })

  it('should return valid=true for E.164 formatted input', () => {
    const result = validatePhoneNumber('+819012345678')
    expect(result.valid).toBe(true)
    expect(result.normalized).toBe('+819012345678')
  })
})

describe('maskPhoneNumber', () => {
  it('should mask 090 number correctly', () => {
    expect(maskPhoneNumber('09012345678')).toBe('090-****-5678')
  })

  it('should mask 080 number correctly', () => {
    expect(maskPhoneNumber('08011112222')).toBe('080-****-2222')
  })

  it('should mask 070 number correctly', () => {
    expect(maskPhoneNumber('07033334444')).toBe('070-****-4444')
  })

  it('should handle E.164 formatted input', () => {
    expect(maskPhoneNumber('+819012345678')).toBe('090-****-5678')
  })

  it('should handle hyphenated input', () => {
    expect(maskPhoneNumber('090-1234-5678')).toBe('090-****-5678')
  })
})

describe('safeCompareCodeHash', () => {
  it('should return true for matching code and hash', () => {
    const code = '123456'
    const hash = hashVerificationCode(code)
    expect(safeCompareCodeHash(code, hash)).toBe(true)
  })

  it('should return false for non-matching code', () => {
    const hash = hashVerificationCode('123456')
    expect(safeCompareCodeHash('654321', hash)).toBe(false)
  })

  it('should return false for tampered hash', () => {
    const hash = 'a'.repeat(64)
    expect(safeCompareCodeHash('123456', hash)).toBe(false)
  })
})
