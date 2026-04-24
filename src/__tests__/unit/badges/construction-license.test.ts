// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest'

// Tests written first (TDD). Implementation follows in src/lib/badges/construction-license.ts

describe('AUTHORITY_CODES', () => {
  let AUTHORITY_CODES: Record<string, string>

  beforeAll(async () => {
    const mod = await import('@/lib/badges/construction-license')
    AUTHORITY_CODES = mod.AUTHORITY_CODES
  })

  it('contains 48 codes (00 for 大臣 + 01-47 for 各都道府県知事)', () => {
    expect(Object.keys(AUTHORITY_CODES)).toHaveLength(48)
  })

  it('has code 00 for 国土交通大臣', () => {
    expect(AUTHORITY_CODES['00']).toBe('国土交通大臣')
  })

  it('has code 01 for 北海道知事', () => {
    expect(AUTHORITY_CODES['01']).toBe('北海道知事')
  })

  it('has code 13 for 東京都知事', () => {
    expect(AUTHORITY_CODES['13']).toBe('東京都知事')
  })

  it('has code 47 for 沖縄県知事', () => {
    expect(AUTHORITY_CODES['47']).toBe('沖縄県知事')
  })

  it('has all consecutive codes from 00 to 47', () => {
    for (let i = 0; i <= 47; i++) {
      const code = String(i).padStart(2, '0')
      expect(AUTHORITY_CODES).toHaveProperty(code)
      expect(typeof AUTHORITY_CODES[code]).toBe('string')
      expect(AUTHORITY_CODES[code].length).toBeGreaterThan(0)
    }
  })
})

describe('CONSTRUCTION_LICENSE_TYPES', () => {
  let CONSTRUCTION_LICENSE_TYPES: readonly string[]

  beforeAll(async () => {
    const mod = await import('@/lib/badges/construction-license')
    CONSTRUCTION_LICENSE_TYPES = mod.CONSTRUCTION_LICENSE_TYPES
  })

  it('contains exactly 29 license types', () => {
    expect(CONSTRUCTION_LICENSE_TYPES).toHaveLength(29)
  })

  it('includes 土木一式', () => {
    expect(CONSTRUCTION_LICENSE_TYPES).toContain('土木一式')
  })

  it('includes 建築一式', () => {
    expect(CONSTRUCTION_LICENSE_TYPES).toContain('建築一式')
  })

  it('includes 解体', () => {
    expect(CONSTRUCTION_LICENSE_TYPES).toContain('解体')
  })

  it('has no duplicates', () => {
    const unique = new Set(CONSTRUCTION_LICENSE_TYPES)
    expect(unique.size).toBe(CONSTRUCTION_LICENSE_TYPES.length)
  })
})

describe('LICENSE_TYPE_CATEGORIES', () => {
  let LICENSE_TYPE_CATEGORIES: Record<string, string[]>
  let CONSTRUCTION_LICENSE_TYPES: readonly string[]

  beforeAll(async () => {
    const mod = await import('@/lib/badges/construction-license')
    LICENSE_TYPE_CATEGORIES = mod.LICENSE_TYPE_CATEGORIES
    CONSTRUCTION_LICENSE_TYPES = mod.CONSTRUCTION_LICENSE_TYPES
  })

  it('covers all 29 license types exactly once', () => {
    const allTypes = Object.values(LICENSE_TYPE_CATEGORIES).flat()
    expect(allTypes).toHaveLength(29)
    const unique = new Set(allTypes)
    expect(unique.size).toBe(29)
    for (const t of allTypes) {
      expect(CONSTRUCTION_LICENSE_TYPES).toContain(t)
    }
  })
})

describe('normalizeConstructionLicenseInput', () => {
  let normalizeConstructionLicenseInput: (input: {
    authorityCode: string
    licenseCategory: 'general' | 'special'
    licenseYear: string
    licenseNumber: string
    licensedTypes: string[]
  }) => {
    authorityCode: string
    licenseCategory: 'general' | 'special'
    licenseYear: string
    licenseNumber: string
    licensedTypes: string[]
  }

  beforeAll(async () => {
    const mod = await import('@/lib/badges/construction-license')
    normalizeConstructionLicenseInput = mod.normalizeConstructionLicenseInput
  })

  it('converts full-width digits to half-width in licenseYear', () => {
    const result = normalizeConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '０５',
      licenseNumber: '123456',
      licensedTypes: ['大工'],
    })
    expect(result.licenseYear).toBe('05')
  })

  it('converts full-width digits to half-width in licenseNumber', () => {
    const result = normalizeConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '１２３４５６',
      licensedTypes: ['大工'],
    })
    expect(result.licenseNumber).toBe('123456')
  })

  it('pads licenseNumber with leading zeros to 6 digits', () => {
    const result = normalizeConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '1234',
      licensedTypes: ['大工'],
    })
    expect(result.licenseNumber).toBe('001234')
  })

  it('trims whitespace from all string fields', () => {
    const result = normalizeConstructionLicenseInput({
      authorityCode: ' 13 ',
      licenseCategory: 'general',
      licenseYear: ' 05 ',
      licenseNumber: ' 123456 ',
      licensedTypes: ['大工'],
    })
    expect(result.authorityCode).toBe('13')
    expect(result.licenseYear).toBe('05')
    expect(result.licenseNumber).toBe('123456')
  })

  it('removes hyphens from licenseNumber', () => {
    const result = normalizeConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '123-456',
      licensedTypes: ['大工'],
    })
    expect(result.licenseNumber).toBe('123456')
  })
})

describe('validateConstructionLicenseInput', () => {
  let validateConstructionLicenseInput: (input: {
    authorityCode: string
    licenseCategory: 'general' | 'special'
    licenseYear: string
    licenseNumber: string
    licensedTypes: string[]
  }) => { valid: boolean; errors: string[] }

  beforeAll(async () => {
    const mod = await import('@/lib/badges/construction-license')
    validateConstructionLicenseInput = mod.validateConstructionLicenseInput
  })

  // ── 正常系 ────────────────────────────────────────

  it('accepts valid input: 大臣許可 + 一般', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '00',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '123456',
      licensedTypes: ['土木一式'],
    })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('accepts valid input: 知事許可 + 特定', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'special',
      licenseYear: '03',
      licenseNumber: '000001',
      licensedTypes: ['建築一式', '大工'],
    })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('accepts valid input: 北海道知事 + 一般', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '01',
      licenseCategory: 'general',
      licenseYear: '07',
      licenseNumber: '999999',
      licensedTypes: ['電気'],
    })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('accepts valid input: 沖縄県知事 + 特定', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '47',
      licenseCategory: 'special',
      licenseYear: '01',
      licenseNumber: '000100',
      licensedTypes: ['解体'],
    })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('accepts valid input: multiple licensed types', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '27',
      licenseCategory: 'general',
      licenseYear: '06',
      licenseNumber: '054321',
      licensedTypes: ['土木一式', '建築一式', '大工', '左官', '電気'],
    })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('accepts valid input: year 08 (令和8年)', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '00',
      licenseCategory: 'general',
      licenseYear: '08',
      licenseNumber: '123456',
      licensedTypes: ['管'],
    })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  // ── 異常系 ────────────────────────────────────────

  it('rejects invalid authority code (48)', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '48',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '123456',
      licensedTypes: ['大工'],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('許可権者'))).toBe(true)
  })

  it('rejects invalid authority code (99)', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '99',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '123456',
      licensedTypes: ['大工'],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('許可権者'))).toBe(true)
  })

  it('rejects license number with fewer than 6 digits', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '12345',
      licensedTypes: ['大工'],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('6桁'))).toBe(true)
  })

  it('rejects license number with more than 6 digits', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '1234567',
      licensedTypes: ['大工'],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('6桁'))).toBe(true)
  })

  it('rejects empty licensedTypes', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '123456',
      licensedTypes: [],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('業種'))).toBe(true)
  })

  it('rejects invalid license year (non-2-digit)', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '5',
      licenseNumber: '123456',
      licensedTypes: ['大工'],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('年度'))).toBe(true)
  })

  it('rejects license number containing non-digits after normalization', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '12345a',
      licensedTypes: ['大工'],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('6桁'))).toBe(true)
  })

  it('rejects licensedTypes containing values outside CONSTRUCTION_LICENSE_TYPES', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '123456',
      licensedTypes: ['大工', '架空の業種'],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('業種'))).toBe(true)
  })

  it('rejects duplicate licensedTypes', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '123456',
      licensedTypes: ['大工', '大工'],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('重複'))).toBe(true)
  })

  it('rejects future license year (current 令和 + 2)', () => {
    // Current year in Reiwa: 2026 - 2018 = 8 (令和8年)
    // Future: 10 (令和10年 = 2028)
    const result = validateConstructionLicenseInput({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '10',
      licenseNumber: '123456',
      licensedTypes: ['大工'],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('年度'))).toBe(true)
  })

  it('accumulates multiple errors', () => {
    const result = validateConstructionLicenseInput({
      authorityCode: '99',
      licenseCategory: 'general',
      licenseYear: '5',
      licenseNumber: '123',
      licensedTypes: [],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThanOrEqual(3)
  })
})

describe('formatLicenseDisplay', () => {
  let formatLicenseDisplay: (input: {
    authorityCode: string
    licenseCategory: 'general' | 'special'
    licenseYear: string
    licenseNumber: string
    licensedTypes: string[]
  }) => string

  beforeAll(async () => {
    const mod = await import('@/lib/badges/construction-license')
    formatLicenseDisplay = mod.formatLicenseDisplay
  })

  it('formats 東京都知事 + 一般 correctly', () => {
    const result = formatLicenseDisplay({
      authorityCode: '13',
      licenseCategory: 'general',
      licenseYear: '05',
      licenseNumber: '123456',
      licensedTypes: ['大工'],
    })
    expect(result).toBe('東京都知事許可（般－05）第123456号')
  })

  it('formats 国土交通大臣 + 特定 correctly', () => {
    const result = formatLicenseDisplay({
      authorityCode: '00',
      licenseCategory: 'special',
      licenseYear: '03',
      licenseNumber: '000001',
      licensedTypes: ['土木一式'],
    })
    expect(result).toBe('国土交通大臣許可（特－03）第000001号')
  })

  it('formats 北海道知事 + 一般 correctly', () => {
    const result = formatLicenseDisplay({
      authorityCode: '01',
      licenseCategory: 'general',
      licenseYear: '07',
      licenseNumber: '999999',
      licensedTypes: ['電気'],
    })
    expect(result).toBe('北海道知事許可（般－07）第999999号')
  })

  it('formats 大阪府知事 + 特定 correctly', () => {
    const result = formatLicenseDisplay({
      authorityCode: '27',
      licenseCategory: 'special',
      licenseYear: '06',
      licenseNumber: '054321',
      licensedTypes: ['建築一式'],
    })
    expect(result).toBe('大阪府知事許可（特－06）第054321号')
  })
})

describe('constructionLicenseBadgeConfig', () => {
  let constructionLicenseBadgeConfig: {
    badgeType: string
    title: string
    description: string
    fields: unknown[]
    documentUpload: { enabled: boolean; maxFiles: number }
  }

  beforeAll(async () => {
    const mod = await import('@/lib/badges/construction-license')
    constructionLicenseBadgeConfig = mod.constructionLicenseBadgeConfig
  })

  it('has badgeType construction_license', () => {
    expect(constructionLicenseBadgeConfig.badgeType).toBe('construction_license')
  })

  it('has a non-empty title', () => {
    expect(constructionLicenseBadgeConfig.title.length).toBeGreaterThan(0)
  })

  it('has document upload enabled with maxFiles 1', () => {
    expect(constructionLicenseBadgeConfig.documentUpload.enabled).toBe(true)
    expect(constructionLicenseBadgeConfig.documentUpload.maxFiles).toBe(1)
  })
})
