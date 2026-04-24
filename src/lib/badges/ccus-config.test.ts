import { describe, it, expect } from 'vitest'
import {
  CCUS_BADGE_FORM_CONFIG,
  CCUS_REVIEW_GUIDANCE,
  CCUS_BADGE_EXPIRES_DAYS,
  buildCcusMetadata,
} from './ccus-config'
import type { CcusBadgeMetadata } from './ccus-config'

describe('CCUS_BADGE_FORM_CONFIG', () => {
  it('should have badgeType = ccus', () => {
    expect(CCUS_BADGE_FORM_CONFIG.badgeType).toBe('ccus')
  })

  it('should have 2 fields (ccusBusinessId + documentType)', () => {
    expect(CCUS_BADGE_FORM_CONFIG.fields).toHaveLength(2)
  })

  it('should have ccusBusinessId as optional field', () => {
    const field = CCUS_BADGE_FORM_CONFIG.fields.find((f) => f.name === 'ccusBusinessId')
    expect(field).toBeDefined()
    expect(field!.required).toBe(false)
    expect(field!.type).toBe('text')
  })

  it('should have documentType as required select field', () => {
    const field = CCUS_BADGE_FORM_CONFIG.fields.find((f) => f.name === 'documentType')
    expect(field).toBeDefined()
    expect(field!.required).toBe(true)
    expect(field!.type).toBe('select')
    expect(field!.options).toHaveLength(3)
  })

  it('should have documentUpload enabled with maxFiles=3', () => {
    expect(CCUS_BADGE_FORM_CONFIG.documentUpload.enabled).toBe(true)
    expect(CCUS_BADGE_FORM_CONFIG.documentUpload.maxFiles).toBe(3)
  })

  it('should accept jpeg, png, pdf', () => {
    expect(CCUS_BADGE_FORM_CONFIG.documentUpload.acceptedTypes).toEqual([
      'image/jpeg',
      'image/png',
      'application/pdf',
    ])
  })
})

describe('CCUS_REVIEW_GUIDANCE', () => {
  it('should have a title', () => {
    expect(CCUS_REVIEW_GUIDANCE.title).toBeTruthy()
  })

  it('should have non-empty checkpoints', () => {
    expect(CCUS_REVIEW_GUIDANCE.checkpoints.length).toBeGreaterThan(0)
  })

  it('should have at least 5 checkpoints', () => {
    expect(CCUS_REVIEW_GUIDANCE.checkpoints).toHaveLength(5)
  })
})

describe('CCUS_BADGE_EXPIRES_DAYS', () => {
  it('should be 365 days', () => {
    expect(CCUS_BADGE_EXPIRES_DAYS).toBe(365)
  })
})

describe('buildCcusMetadata', () => {
  it('should build metadata with ccusBusinessId and documentType', () => {
    const formData = {
      ccusBusinessId: '12345678901234',
      documentType: 'card_photo',
    }
    const result = buildCcusMetadata(formData)
    expect(result).toEqual<CcusBadgeMetadata>({
      ccusBusinessId: '12345678901234',
      documentType: 'card_photo',
      verificationMethod: 'manual_review',
    })
  })

  it('should handle missing ccusBusinessId (optional field)', () => {
    const formData = {
      documentType: 'registration_screenshot',
    }
    const result = buildCcusMetadata(formData)
    expect(result).toEqual<CcusBadgeMetadata>({
      documentType: 'registration_screenshot',
      verificationMethod: 'manual_review',
    })
  })

  it('should handle "both" documentType', () => {
    const formData = {
      ccusBusinessId: '99999999999999',
      documentType: 'both',
    }
    const result = buildCcusMetadata(formData)
    expect(result).toEqual<CcusBadgeMetadata>({
      ccusBusinessId: '99999999999999',
      documentType: 'both',
      verificationMethod: 'manual_review',
    })
  })

  it('should always set verificationMethod to manual_review', () => {
    const result = buildCcusMetadata({ documentType: 'card_photo' })
    expect(result.verificationMethod).toBe('manual_review')
  })

  it('should not include ccusBusinessId key when undefined', () => {
    const result = buildCcusMetadata({ documentType: 'card_photo' })
    expect('ccusBusinessId' in result).toBe(false)
  })
})
