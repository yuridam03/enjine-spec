import { describe, it, expect } from 'vitest'
import {
  GREENSITE_BADGE_FORM_CONFIG,
  GREENSITE_REVIEW_GUIDANCE,
  GREENSITE_BADGE_EXPIRES_DAYS,
  GREENSITE_REJECTION_PRESETS,
  buildGreensiteMetadata,
  validateGreensiteFormData,
} from './greensite-config'
import type { GreensiteBadgeMetadata } from './greensite-config'

describe('GREENSITE_BADGE_FORM_CONFIG', () => {
  it('should have badgeType = greensite', () => {
    expect(GREENSITE_BADGE_FORM_CONFIG.badgeType).toBe('greensite')
  })

  it('should have 1 field (greensiteCompanyCode)', () => {
    expect(GREENSITE_BADGE_FORM_CONFIG.fields).toHaveLength(1)
  })

  it('should have greensiteCompanyCode as optional field', () => {
    const field = GREENSITE_BADGE_FORM_CONFIG.fields.find((f) => f.name === 'greensiteCompanyCode')
    expect(field).toBeDefined()
    expect(field!.required).toBe(false)
    expect(field!.type).toBe('text')
  })

  it('should have documentUpload enabled with maxFiles=3', () => {
    expect(GREENSITE_BADGE_FORM_CONFIG.documentUpload.enabled).toBe(true)
    expect(GREENSITE_BADGE_FORM_CONFIG.documentUpload.maxFiles).toBe(3)
  })

  it('should accept jpeg, png, pdf', () => {
    expect(GREENSITE_BADGE_FORM_CONFIG.documentUpload.acceptedTypes).toEqual([
      'image/jpeg',
      'image/png',
      'application/pdf',
    ])
  })
})

describe('GREENSITE_REVIEW_GUIDANCE', () => {
  it('should have a title', () => {
    expect(GREENSITE_REVIEW_GUIDANCE.title).toBeTruthy()
  })

  it('should have non-empty checkpoints', () => {
    expect(GREENSITE_REVIEW_GUIDANCE.checkpoints.length).toBeGreaterThan(0)
  })

  it('should have at least 5 checkpoints', () => {
    expect(GREENSITE_REVIEW_GUIDANCE.checkpoints).toHaveLength(5)
  })
})

describe('GREENSITE_BADGE_EXPIRES_DAYS', () => {
  it('should be 365 days', () => {
    expect(GREENSITE_BADGE_EXPIRES_DAYS).toBe(365)
  })
})

describe('GREENSITE_REJECTION_PRESETS', () => {
  it('should have at least 3 presets', () => {
    expect(GREENSITE_REJECTION_PRESETS.length).toBeGreaterThanOrEqual(3)
  })

  it('should all be non-empty strings', () => {
    for (const preset of GREENSITE_REJECTION_PRESETS) {
      expect(typeof preset).toBe('string')
      expect(preset.trim().length).toBeGreaterThan(0)
    }
  })
})

describe('validateGreensiteFormData', () => {
  it('should pass with valid company code (digits only, 1-10 chars)', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: '1234567' })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('should pass with 1-digit code', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: '1' })
    expect(result.valid).toBe(true)
  })

  it('should pass with 10-digit code', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: '1234567890' })
    expect(result.valid).toBe(true)
  })

  it('should pass when greensiteCompanyCode is undefined (optional)', () => {
    const result = validateGreensiteFormData({})
    expect(result.valid).toBe(true)
  })

  it('should pass when greensiteCompanyCode is null', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: null })
    expect(result.valid).toBe(true)
  })

  it('should pass when greensiteCompanyCode is empty string', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: '' })
    expect(result.valid).toBe(true)
  })

  it('should pass when greensiteCompanyCode is whitespace only', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: '   ' })
    expect(result.valid).toBe(true)
  })

  it('should fail with alphabetic characters', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: 'abc123' })
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })

  it('should fail with 11+ digit code', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: '12345678901' })
    expect(result.valid).toBe(false)
  })

  it('should fail with full-width digits', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: '１２３４５６７' })
    expect(result.valid).toBe(false)
  })

  it('should fail when greensiteCompanyCode is a number type', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: 1234567 })
    expect(result.valid).toBe(false)
  })

  it('should fail when greensiteCompanyCode is an array', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: ['1234567'] })
    expect(result.valid).toBe(false)
  })

  it('should fail when greensiteCompanyCode is an object', () => {
    const result = validateGreensiteFormData({ greensiteCompanyCode: { code: '1234567' } })
    expect(result.valid).toBe(false)
  })
})

describe('buildGreensiteMetadata', () => {
  it('should build metadata with greensiteCompanyCode', () => {
    const formData = { greensiteCompanyCode: '1234567' }
    const result = buildGreensiteMetadata(formData)
    expect(result).toEqual<GreensiteBadgeMetadata>({
      greensiteCompanyCode: '1234567',
      verificationMethod: 'manual_review',
    })
  })

  it('should handle missing greensiteCompanyCode (optional field)', () => {
    const result = buildGreensiteMetadata({})
    expect(result).toEqual<GreensiteBadgeMetadata>({
      verificationMethod: 'manual_review',
    })
  })

  it('should not include greensiteCompanyCode key when undefined', () => {
    const result = buildGreensiteMetadata({})
    expect('greensiteCompanyCode' in result).toBe(false)
  })

  it('should not include greensiteCompanyCode key when empty string', () => {
    const result = buildGreensiteMetadata({ greensiteCompanyCode: '' })
    expect('greensiteCompanyCode' in result).toBe(false)
  })

  it('should not include greensiteCompanyCode key when whitespace only', () => {
    const result = buildGreensiteMetadata({ greensiteCompanyCode: '   ' })
    expect('greensiteCompanyCode' in result).toBe(false)
  })

  it('should always set verificationMethod to manual_review', () => {
    const result = buildGreensiteMetadata({ greensiteCompanyCode: '1234567' })
    expect(result.verificationMethod).toBe('manual_review')
  })

  it('should trim greensiteCompanyCode', () => {
    const result = buildGreensiteMetadata({ greensiteCompanyCode: ' 1234567 ' })
    expect(result.greensiteCompanyCode).toBe('1234567')
  })
})
