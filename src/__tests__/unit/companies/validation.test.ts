// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  validateCreateCompanyInput,
  validateUpdateCompanyInput,
} from '@/lib/companies/validation'

describe('validateCreateCompanyInput', () => {
  const validInput = {
    name: 'テスト建設株式会社',
    address: '東京都渋谷区1-2-3',
    contactInfo: '03-1234-5678',
  }

  it('accepts valid input with required fields only', () => {
    const result = validateCreateCompanyInput(validInput)
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.name).toBe(validInput.name)
      expect(result.address).toBe(validInput.address)
      expect(result.contactInfo).toBe(validInput.contactInfo)
    }
  })

  it('accepts valid input with all fields', () => {
    const result = validateCreateCompanyInput({
      ...validInput,
      constructionLicenseNumber: '東京都知事許可第12345号',
      strengths: '木造建築に強み',
      specialties: '住宅リフォーム',
    })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.constructionLicenseNumber).toBe('東京都知事許可第12345号')
      expect(result.strengths).toBe('木造建築に強み')
      expect(result.specialties).toBe('住宅リフォーム')
    }
  })

  it('rejects missing name', () => {
    const result = validateCreateCompanyInput({
      address: '東京都',
      contactInfo: '03-1234-5678',
    })
    expect('error' in result).toBe(true)
  })

  it('rejects missing address', () => {
    const result = validateCreateCompanyInput({
      name: 'テスト',
      contactInfo: '03-1234-5678',
    })
    expect('error' in result).toBe(true)
  })

  it('rejects missing contactInfo', () => {
    const result = validateCreateCompanyInput({
      name: 'テスト',
      address: '東京都',
    })
    expect('error' in result).toBe(true)
  })

  it('rejects empty name', () => {
    const result = validateCreateCompanyInput({ ...validInput, name: '' })
    expect('error' in result).toBe(true)
  })

  it('rejects name exceeding 200 characters', () => {
    const result = validateCreateCompanyInput({ ...validInput, name: 'あ'.repeat(201) })
    expect('error' in result).toBe(true)
  })

  it('rejects address exceeding 500 characters', () => {
    const result = validateCreateCompanyInput({ ...validInput, address: 'あ'.repeat(501) })
    expect('error' in result).toBe(true)
  })

  it('rejects contactInfo exceeding 500 characters', () => {
    const result = validateCreateCompanyInput({ ...validInput, contactInfo: 'あ'.repeat(501) })
    expect('error' in result).toBe(true)
  })

  it('rejects constructionLicenseNumber exceeding 50 characters', () => {
    const result = validateCreateCompanyInput({
      ...validInput,
      constructionLicenseNumber: 'あ'.repeat(51),
    })
    expect('error' in result).toBe(true)
  })

  it('rejects strengths exceeding 2000 characters', () => {
    const result = validateCreateCompanyInput({
      ...validInput,
      strengths: 'あ'.repeat(2001),
    })
    expect('error' in result).toBe(true)
  })

  it('rejects specialties exceeding 2000 characters', () => {
    const result = validateCreateCompanyInput({
      ...validInput,
      specialties: 'あ'.repeat(2001),
    })
    expect('error' in result).toBe(true)
  })

  it('rejects non-string name', () => {
    const result = validateCreateCompanyInput({ ...validInput, name: 123 })
    expect('error' in result).toBe(true)
  })

  it('rejects non-object input', () => {
    const result = validateCreateCompanyInput('string')
    expect('error' in result).toBe(true)
  })

  it('rejects null input', () => {
    const result = validateCreateCompanyInput(null)
    expect('error' in result).toBe(true)
  })

  it('trims whitespace from string fields', () => {
    const result = validateCreateCompanyInput({
      name: '  テスト建設  ',
      address: '  東京都  ',
      contactInfo: '  03-1234-5678  ',
    })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.name).toBe('テスト建設')
      expect(result.address).toBe('東京都')
      expect(result.contactInfo).toBe('03-1234-5678')
    }
  })
})

describe('validateUpdateCompanyInput', () => {
  it('accepts valid single-field update', () => {
    const result = validateUpdateCompanyInput({ name: '新しい名前' })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.name).toBe('新しい名前')
    }
  })

  it('accepts multiple fields', () => {
    const result = validateUpdateCompanyInput({
      name: '新名前',
      address: '新住所',
      strengths: '新しい強み',
    })
    expect('error' in result).toBe(false)
  })

  it('accepts null for optional fields (clear value)', () => {
    const result = validateUpdateCompanyInput({
      constructionLicenseNumber: null,
      strengths: null,
      specialties: null,
    })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.constructionLicenseNumber).toBeNull()
      expect(result.strengths).toBeNull()
      expect(result.specialties).toBeNull()
    }
  })

  it('rejects empty object (no fields)', () => {
    const result = validateUpdateCompanyInput({})
    expect('error' in result).toBe(true)
  })

  it('rejects name exceeding 200 characters', () => {
    const result = validateUpdateCompanyInput({ name: 'あ'.repeat(201) })
    expect('error' in result).toBe(true)
  })

  it('silently ignores disallowed fields (status, referral_code, etc.)', () => {
    const result = validateUpdateCompanyInput({
      name: '新名前',
      status: 'active',
      referralCode: 'HACK',
      referralCount: 999,
    })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.name).toBe('新名前')
      expect((result as Record<string, unknown>).status).toBeUndefined()
      expect((result as Record<string, unknown>).referralCode).toBeUndefined()
    }
  })

  it('rejects when only disallowed fields are provided', () => {
    const result = validateUpdateCompanyInput({ status: 'active', referralCode: 'HACK' })
    expect('error' in result).toBe(true)
  })

  it('rejects non-object input', () => {
    const result = validateUpdateCompanyInput('string')
    expect('error' in result).toBe(true)
  })

  it('rejects null input', () => {
    const result = validateUpdateCompanyInput(null)
    expect('error' in result).toBe(true)
  })

  it('rejects empty string name', () => {
    const result = validateUpdateCompanyInput({ name: '' })
    expect('error' in result).toBe(true)
  })

  it('trims whitespace from string fields', () => {
    const result = validateUpdateCompanyInput({ name: '  新名前  ' })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.name).toBe('新名前')
    }
  })

  it('accepts a valid invoice registration number', () => {
    const result = validateUpdateCompanyInput({
      invoiceRegistrationNumber: '  T1234567890123  ',
    })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.invoiceRegistrationNumber).toBe('T1234567890123')
    }
  })

  it('accepts null to clear invoice registration number', () => {
    const result = validateUpdateCompanyInput({
      invoiceRegistrationNumber: null,
    })
    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.invoiceRegistrationNumber).toBeNull()
    }
  })

  it('rejects an invalid invoice registration number format', () => {
    const result = validateUpdateCompanyInput({
      invoiceRegistrationNumber: '1234567890123',
    })
    expect(result).toEqual({
      error: 'invoiceRegistrationNumber must be in T followed by 13 digits format',
    })
  })
})
