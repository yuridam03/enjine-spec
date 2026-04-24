// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { validateReceivingInterestInput } from '@/lib/companies/validation'

describe('validateReceivingInterestInput', () => {
  it('accepts "urgent"', () => {
    const result = validateReceivingInterestInput({ receivingInterest: 'urgent' })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.receivingInterest).toBe('urgent')
    }
  })

  it('accepts "soon"', () => {
    const result = validateReceivingInterestInput({ receivingInterest: 'soon' })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.receivingInterest).toBe('soon')
    }
  })

  it('accepts "if_timing"', () => {
    const result = validateReceivingInterestInput({ receivingInterest: 'if_timing' })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.receivingInterest).toBe('if_timing')
    }
  })

  it('rejects invalid value', () => {
    const result = validateReceivingInterestInput({ receivingInterest: 'invalid' })
    expect('error' in result).toBe(true)
    if ('error' in result) {
      expect(result.error).toContain('receivingInterest must be one of')
    }
  })

  it('rejects empty string', () => {
    const result = validateReceivingInterestInput({ receivingInterest: '' })
    expect('error' in result).toBe(true)
    if ('error' in result) {
      expect(result.error).toContain('receivingInterest is required')
    }
  })

  it('rejects null body', () => {
    const result = validateReceivingInterestInput(null)
    expect('error' in result).toBe(true)
    if ('error' in result) {
      expect(result.error).toBe('Request body is required')
    }
  })

  it('rejects missing receivingInterest field', () => {
    const result = validateReceivingInterestInput({})
    expect('error' in result).toBe(true)
    if ('error' in result) {
      expect(result.error).toContain('receivingInterest is required')
    }
  })

  it('rejects non-string receivingInterest', () => {
    const result = validateReceivingInterestInput({ receivingInterest: 123 })
    expect('error' in result).toBe(true)
    if ('error' in result) {
      expect(result.error).toContain('receivingInterest is required')
    }
  })

  it('rejects non-object body', () => {
    const result = validateReceivingInterestInput('string')
    expect('error' in result).toBe(true)
  })
})
