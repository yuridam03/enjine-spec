import { describe, expect, it } from 'vitest'
import { buildCompanyBusinessSummary } from './company-business-summary'

describe('buildCompanyBusinessSummary', () => {
  it('combines business categories, specialties, and strengths', () => {
    const result = buildCompanyBusinessSummary({
      businessCategoryLargeCodes: ['large_02'],
      businessCategorySmallCodes: ['small_02_01'],
      specialties: '木造住宅',
      strengths: '地域密着で迅速対応',
    })

    expect(result).toContain('対応業種: 建築工事業（建築一式工事）')
    expect(result).toContain('得意分野: 木造住宅')
    expect(result).toContain('強み・こだわり: 地域密着で迅速対応')
  })

  it('omits empty sections', () => {
    const result = buildCompanyBusinessSummary({
      businessCategoryLargeCodes: null,
      businessCategorySmallCodes: null,
      specialties: '  ',
      strengths: null,
    })

    expect(result).toBe('')
  })
})
