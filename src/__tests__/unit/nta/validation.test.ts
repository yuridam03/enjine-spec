// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { validateCorporateNumber } from '@/lib/nta/validation'

describe('validateCorporateNumber', () => {
  // Verified check digits (manually computed):
  // body 000012010001 → sum=6, check=3 → 3000012010001
  // body 000012050002 → sum=11, check=7 → 7000012050002
  // body 123456789012 → sum=74, check=7 → 7123456789012

  it('accepts a valid 13-digit corporate number with correct check digit', () => {
    const result = validateCorporateNumber('3000012010001')
    expect(result.valid).toBe(true)
    expect(result.error).toBeUndefined()
  })

  it('accepts another valid corporate number', () => {
    const result = validateCorporateNumber('7000012050002')
    expect(result.valid).toBe(true)
    expect(result.error).toBeUndefined()
  })

  it('accepts a third valid corporate number', () => {
    const result = validateCorporateNumber('7123456789012')
    expect(result.valid).toBe(true)
    expect(result.error).toBeUndefined()
  })

  it('rejects a number with incorrect check digit', () => {
    // Correct check digit for body 000012010001 is 3, not 5
    const result = validateCorporateNumber('5000012010001')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('チェックディジット')
  })

  it('rejects a number shorter than 13 digits', () => {
    const result = validateCorporateNumber('123456789012')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('13桁')
  })

  it('rejects a number longer than 13 digits', () => {
    const result = validateCorporateNumber('12345678901234')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('13桁')
  })

  it('rejects non-numeric characters', () => {
    const result = validateCorporateNumber('300001201000a')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('13桁')
  })

  it('rejects an empty string', () => {
    const result = validateCorporateNumber('')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('13桁')
  })

  it('rejects a string with spaces', () => {
    const result = validateCorporateNumber('3000 0120 1000 1')
    expect(result.valid).toBe(false)
    expect(result.error).toContain('13桁')
  })
})
