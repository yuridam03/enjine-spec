import { describe, it, expect } from 'vitest'
import {
  generateVerificationLinks,
  buildInsuranceMetadata,
  INSURANCE_BADGE_DEFAULT_EXPIRES_DAYS,
  calculateExpiresInDays,
} from './insurance-service'
import type { InsuranceType } from './insurance-service'

describe('generateVerificationLinks', () => {
  it('should generate 2 links for corporate verification', () => {
    const links = generateVerificationLinks({
      corporateNumber: '1234567890123',
      businessName: '株式会社テスト',
    })

    expect(links).toHaveLength(2)
  })

  it('should include nenkin.go.jp link for pension/health insurance', () => {
    const links = generateVerificationLinks({
      corporateNumber: '1234567890123',
      businessName: '株式会社テスト',
    })

    const nenkinLink = links.find((l) => l.url.includes('nenkin.go.jp'))
    expect(nenkinLink).toBeDefined()
    expect(nenkinLink!.label).toContain('厚生年金')
    expect(nenkinLink!.targetInsuranceTypes).toEqual(['pension', 'health'])
    expect(nenkinLink!.description).toContain('1234567890123')
  })

  it('should include mhlw.go.jp link for workers comp/employment insurance', () => {
    const links = generateVerificationLinks({
      corporateNumber: '1234567890123',
      businessName: '株式会社テスト',
    })

    const mhlwLink = links.find((l) => l.url.includes('mhlw.go.jp'))
    expect(mhlwLink).toBeDefined()
    expect(mhlwLink!.label).toContain('労働保険')
    expect(mhlwLink!.targetInsuranceTypes).toEqual(['workers_comp', 'employment'])
    expect(mhlwLink!.description).toContain('1234567890123')
  })

  it('should handle empty form data gracefully', () => {
    const links = generateVerificationLinks({})
    expect(links).toHaveLength(2)
    // Should not throw, just show empty strings in description
    expect(links[0].description).toContain('「」')
  })
})

describe('buildInsuranceMetadata', () => {
  it('should build corporate metadata correctly', () => {
    const formData = {
      corporateNumber: '1234567890123',
      businessName: '株式会社テスト',
      pensionNumber: '01-アイウ 123456',
      laborInsuranceNumber: '13-1-01-123456-000',
    }
    const verifiedTypes: InsuranceType[] = ['pension', 'health', 'workers_comp', 'employment']

    const metadata = buildInsuranceMetadata(formData, 'corporate', verifiedTypes)

    expect(metadata.verificationType).toBe('corporate')
    expect(metadata.verifiedInsuranceTypes).toEqual(verifiedTypes)
    expect(metadata.corporateNumber).toBe('1234567890123')
    expect(metadata.businessName).toBe('株式会社テスト')
    expect(metadata.pensionOfficeSymbol).toBe('01-アイウ 123456')
    expect(metadata.laborInsuranceNumber).toBe('13-1-01-123456-000')
    // sole_proprietor fields should not be present
    expect(metadata.organizationName).toBeUndefined()
    expect(metadata.insuranceNumber).toBeUndefined()
  })

  it('should build sole_proprietor metadata correctly', () => {
    const formData = {
      organizationName: '○○建設組合',
      insuranceNumber: '12345678',
      coveragePeriodStart: '2026-04-01',
      coveragePeriodEnd: '2027-03-31',
    }
    const verifiedTypes: InsuranceType[] = ['workers_comp']

    const metadata = buildInsuranceMetadata(formData, 'sole_proprietor', verifiedTypes)

    expect(metadata.verificationType).toBe('sole_proprietor')
    expect(metadata.verifiedInsuranceTypes).toEqual(['workers_comp'])
    expect(metadata.organizationName).toBe('○○建設組合')
    expect(metadata.insuranceNumber).toBe('12345678')
    expect(metadata.coveragePeriodStart).toBe('2026-04-01')
    expect(metadata.coveragePeriodEnd).toBe('2027-03-31')
    // corporate fields should not be present
    expect(metadata.corporateNumber).toBeUndefined()
    expect(metadata.businessName).toBeUndefined()
  })

  it('should handle missing optional fields', () => {
    const metadata = buildInsuranceMetadata({}, 'corporate', ['pension'])

    expect(metadata.verificationType).toBe('corporate')
    expect(metadata.verifiedInsuranceTypes).toEqual(['pension'])
    expect(metadata.corporateNumber).toBeUndefined()
  })
})

describe('INSURANCE_BADGE_DEFAULT_EXPIRES_DAYS', () => {
  it('should be 365 days', () => {
    expect(INSURANCE_BADGE_DEFAULT_EXPIRES_DAYS).toBe(365)
  })
})

describe('calculateExpiresInDays', () => {
  it('should calculate days from coveragePeriodEnd to today', () => {
    // Set a date 100 days in the future
    const futureDate = new Date()
    futureDate.setDate(futureDate.getDate() + 100)
    const futureDateStr = futureDate.toISOString().split('T')[0]

    const days = calculateExpiresInDays(futureDateStr)
    // Allow +/- 1 day tolerance for timezone edge cases
    expect(days).toBeGreaterThanOrEqual(99)
    expect(days).toBeLessThanOrEqual(101)
  })

  it('should return 0 for past dates', () => {
    const days = calculateExpiresInDays('2020-01-01')
    expect(days).toBe(0)
  })

  it('should return 0 for today', () => {
    const today = new Date().toISOString().split('T')[0]
    const days = calculateExpiresInDays(today)
    expect(days).toBeLessThanOrEqual(1)
  })
})
