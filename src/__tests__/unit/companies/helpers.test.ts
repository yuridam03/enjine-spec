// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  companyRowToResponse,
  companyRowToPublicResponse,
  type CompanyRow,
} from '@/lib/companies/helpers'

const mockRow: CompanyRow = {
  id: 'cmp_SEED000000000000000001',
  name: 'テスト建設',
  address: '東京都渋谷区',
  contact_info: '03-1234-5678',
  construction_license_number: '東京都知事許可第12345号',
  strengths: '木造建築',
  specialties: 'リフォーム',
  logo_url: 'https://example.com/logo.png',
  photo_urls: ['https://example.com/photo1.png'],
  status: 'provisional',
  receiving_interest: 'if_timing',
  receiving_interest_set_at: '2026-03-13T00:00:00Z',
  identity_verification_status: 'none',
  stripe_identity_session_id: null,
  anti_social_check_status: 'none',
  anti_social_check_expires_at: null,
  referral_code: 'ABCD1234',
  referral_count: 0,
  referral_badge: null,
  average_rating: 0,
  rejection_reason: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

describe('companyRowToResponse', () => {
  it('converts all fields from snake_case to camelCase', () => {
    const result = companyRowToResponse(mockRow)
    expect(result.id).toBe(mockRow.id)
    expect(result.name).toBe(mockRow.name)
    expect(result.contactInfo).toBe('電話: 03-1234-5678')
    expect(result.constructionLicenseNumber).toBe(mockRow.construction_license_number)
    expect(result.receivingInterest).toBe(mockRow.receiving_interest)
    expect(result.receivingInterestSetAt).toBe(mockRow.receiving_interest_set_at)
    expect(result.identityVerificationStatus).toBe(mockRow.identity_verification_status)
    expect(result.antiSocialCheckStatus).toBe(mockRow.anti_social_check_status)
    expect(result.antiSocialCheckExpiresAt).toBe(mockRow.anti_social_check_expires_at)
    expect(result.referralCode).toBe(mockRow.referral_code)
    expect(result.referralCount).toBe(mockRow.referral_count)
    expect(result.referralBadge).toBe(mockRow.referral_badge)
    expect(result.averageRating).toBe(mockRow.average_rating)
    expect(result.logoUrl).toBe(mockRow.logo_url)
    expect(result.photoUrls).toEqual(mockRow.photo_urls)
    expect(result.rejectionReason).toBe(mockRow.rejection_reason)
    expect(result.createdAt).toBe(mockRow.created_at)
    expect(result.updatedAt).toBe(mockRow.updated_at)
  })

  it('does not include stripe_identity_session_id', () => {
    const result = companyRowToResponse(mockRow)
    expect('stripeIdentitySessionId' in result).toBe(false)
  })

  it('derives structured fallback fields from legacy address/contact_info when new columns are empty', () => {
    const result = companyRowToResponse(mockRow)
    expect(result.prefecture).toBe('東京都')
    expect(result.city).toBe('渋谷区')
    expect(result.streetAddress).toBeNull()
    expect(result.contactPhone).toBe('03-1234-5678')
    expect(result.address).toBe('東京都渋谷区')
  })
})

describe('companyRowToPublicResponse', () => {
  it('includes only public fields', () => {
    const result = companyRowToPublicResponse(mockRow)
    expect(result.id).toBe(mockRow.id)
    expect(result.name).toBe(mockRow.name)
    expect(result.address).toBe('東京都渋谷区')
    expect(result.strengths).toBe(mockRow.strengths)
    expect(result.specialties).toBe(mockRow.specialties)
    expect(result.status).toBe(mockRow.status)
    expect(result.receivingInterest).toBe(mockRow.receiving_interest)
    expect(result.identityVerificationStatus).toBe(mockRow.identity_verification_status)
    expect(result.antiSocialCheckStatus).toBe(mockRow.anti_social_check_status)
    expect(result.referralBadge).toBe(mockRow.referral_badge)
    expect(result.averageRating).toBe(mockRow.average_rating)
    expect(result.logoUrl).toBe(mockRow.logo_url)
    expect(result.photoUrls).toEqual(mockRow.photo_urls)
    expect(result.createdAt).toBe(mockRow.created_at)
  })

  it('excludes private fields', () => {
    const result = companyRowToPublicResponse(mockRow)
    const keys = Object.keys(result)
    expect(keys).not.toContain('contactInfo')
    expect(keys).not.toContain('constructionLicenseNumber')
    expect(keys).not.toContain('referralCode')
    expect(keys).not.toContain('referralCount')
    expect(keys).not.toContain('rejectionReason')
    expect(keys).not.toContain('updatedAt')
    expect(keys).not.toContain('antiSocialCheckExpiresAt')
    expect(keys).not.toContain('stripeIdentitySessionId')
  })

  it('derives public structured address fields from legacy address when new columns are empty', () => {
    const result = companyRowToPublicResponse(mockRow)
    expect(result.prefecture).toBe('東京都')
    expect(result.city).toBe('渋谷区')
    expect(result.streetAddress).toBeNull()
    expect(result.address).toBe('東京都渋谷区')
  })
})
