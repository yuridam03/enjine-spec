import { describe, it, expect } from 'vitest'
import { INSURANCE_CORPORATE_CONFIG, INSURANCE_SOLE_PROPRIETOR_CONFIG } from './insurance-configs'
import { getInsuranceFormConfig } from './form-configs'

describe('INSURANCE_CORPORATE_CONFIG', () => {
  it('should have badgeType = insurance', () => {
    expect(INSURANCE_CORPORATE_CONFIG.badgeType).toBe('insurance')
  })

  it('should have 5 fields', () => {
    expect(INSURANCE_CORPORATE_CONFIG.fields).toHaveLength(5)
  })

  it('should have corporateNumber as required field', () => {
    const field = INSURANCE_CORPORATE_CONFIG.fields.find((f) => f.name === 'corporateNumber')
    expect(field).toBeDefined()
    expect(field!.required).toBe(true)
  })

  it('should have documentUpload disabled (corporate uses govt search)', () => {
    expect(INSURANCE_CORPORATE_CONFIG.documentUpload.enabled).toBe(false)
  })
})

describe('INSURANCE_SOLE_PROPRIETOR_CONFIG', () => {
  it('should have badgeType = insurance', () => {
    expect(INSURANCE_SOLE_PROPRIETOR_CONFIG.badgeType).toBe('insurance')
  })

  it('should have 3 fields', () => {
    expect(INSURANCE_SOLE_PROPRIETOR_CONFIG.fields).toHaveLength(3)
  })

  it('should have documentUpload enabled with maxFiles=3', () => {
    expect(INSURANCE_SOLE_PROPRIETOR_CONFIG.documentUpload.enabled).toBe(true)
    expect(INSURANCE_SOLE_PROPRIETOR_CONFIG.documentUpload.maxFiles).toBe(3)
  })

  it('should accept jpeg, png, pdf', () => {
    expect(INSURANCE_SOLE_PROPRIETOR_CONFIG.documentUpload.acceptedTypes).toEqual([
      'image/jpeg',
      'image/png',
      'application/pdf',
    ])
  })
})

describe('getInsuranceFormConfig', () => {
  it('should return corporate config when isSoleProprietor is false', () => {
    const config = getInsuranceFormConfig(false)
    expect(config).toBe(INSURANCE_CORPORATE_CONFIG)
  })

  it('should return sole proprietor config when isSoleProprietor is true', () => {
    const config = getInsuranceFormConfig(true)
    expect(config).toBe(INSURANCE_SOLE_PROPRIETOR_CONFIG)
  })
})
