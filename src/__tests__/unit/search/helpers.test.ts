/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { searchResultToResponse, buildUserDetailResponse } from '@/lib/search/helpers'

describe('searchResultToResponse', () => {
  it('converts snake_case RPC result to camelCase response', () => {
    const rpcResult = {
      companies: [
        {
          id: 'cmp_TEST000000000000000001',
          name: 'テスト建設',
          address: '東京都渋谷区',
          strengths: '高品質',
          specialties: '木造建築',
          logo_url: 'https://example.com/logo.png',
          photo_urls: ['https://example.com/p1.jpg'],
          receiving_interest: 'urgent',
          receiving_interest_set_at: '2026-03-01T00:00:00Z',
          identity_verification_status: 'verified',
          anti_social_check_status: 'pending',
          referral_badge: 'gold',
          average_rating: 4.5,
          created_at: '2026-01-01T00:00:00Z',
          users: [
            {
              id: 'usr_TEST000000000000000001',
              display_name: '山田太郎',
              avatar_url: 'https://example.com/avatar.jpg',
              job_category: '大工',
              qualifications: ['一級建築士'],
            },
          ],
        },
      ],
      total: 1,
    }

    const result = searchResultToResponse(rpcResult)
    expect(result.total).toBe(1)
    expect(result.companies).toHaveLength(1)

    const company = result.companies[0]
    expect(company.id).toBe('cmp_TEST000000000000000001')
    expect(company.name).toBe('テスト建設')
    expect(company.logoUrl).toBe('https://example.com/logo.png')
    expect(company.photoUrls).toEqual(['https://example.com/p1.jpg'])
    expect(company.receivingInterest).toBe('urgent')
    expect(company.receivingInterestSetAt).toBe('2026-03-01T00:00:00Z')
    expect(company.identityVerificationStatus).toBe('verified')
    expect(company.antiSocialCheckStatus).toBe('pending')
    expect(company.referralBadge).toBe('gold')
    expect(company.averageRating).toBe(4.5)
    expect(company.createdAt).toBe('2026-01-01T00:00:00Z')

    expect(company.users).toHaveLength(1)
    expect(company.users[0].id).toBe('usr_TEST000000000000000001')
    expect(company.users[0].displayName).toBe('山田太郎')
    expect(company.users[0].avatarUrl).toBe('https://example.com/avatar.jpg')
    expect(company.users[0].jobCategory).toBe('大工')
    expect(company.users[0].qualifications).toEqual(['一級建築士'])
  })

  it('handles null values and empty arrays', () => {
    const rpcResult = {
      companies: [
        {
          id: 'cmp_TEST000000000000000002',
          name: '空会社',
          address: '',
          strengths: null,
          specialties: null,
          logo_url: null,
          photo_urls: null,
          receiving_interest: 'if_timing',
          receiving_interest_set_at: '2026-01-01T00:00:00Z',
          identity_verification_status: 'pending',
          anti_social_check_status: 'pending',
          referral_badge: null,
          average_rating: 0,
          created_at: '2026-01-01T00:00:00Z',
          users: [],
        },
      ],
      total: 1,
    }

    const result = searchResultToResponse(rpcResult)
    const company = result.companies[0]
    expect(company.strengths).toBeNull()
    expect(company.specialties).toBeNull()
    expect(company.logoUrl).toBeNull()
    expect(company.photoUrls).toEqual([])
    expect(company.referralBadge).toBeNull()
    expect(company.users).toEqual([])
  })

  it('handles empty companies array', () => {
    const rpcResult = {
      companies: [],
      total: 0,
    }

    const result = searchResultToResponse(rpcResult)
    expect(result.companies).toEqual([])
    expect(result.total).toBe(0)
  })

  it('does not include non-public fields', () => {
    const rpcResult = {
      companies: [
        {
          id: 'cmp_TEST000000000000000001',
          name: 'テスト建設',
          address: '東京都',
          strengths: null,
          specialties: null,
          logo_url: null,
          photo_urls: null,
          receiving_interest: 'urgent',
          receiving_interest_set_at: '2026-01-01T00:00:00Z',
          identity_verification_status: 'pending',
          anti_social_check_status: 'pending',
          referral_badge: null,
          average_rating: 0,
          created_at: '2026-01-01T00:00:00Z',
          users: [],
          // These should NOT appear in output
          contact_info: 'secret@example.com',
          referral_code: 'ABC123',
          construction_license_number: '123456',
        },
      ],
      total: 1,
    }

    const result = searchResultToResponse(rpcResult)
    const company = result.companies[0] as unknown as Record<string, unknown>
    expect(company).not.toHaveProperty('contactInfo')
    expect(company).not.toHaveProperty('contact_info')
    expect(company).not.toHaveProperty('referralCode')
    expect(company).not.toHaveProperty('referral_code')
    expect(company).not.toHaveProperty('constructionLicenseNumber')
    expect(company).not.toHaveProperty('construction_license_number')
  })
})

describe('buildUserDetailResponse', () => {
  const mockCompany = {
    id: 'cmp_TEST000000000000000001',
    name: 'テスト建設株式会社',
    address: '東京都渋谷区',
    strengths: '高品質な施工',
    specialties: '木造建築',
    logo_url: 'https://example.com/logo.png',
    photo_urls: ['https://example.com/p1.jpg'],
    website_url: 'https://example.com',
    instagram_url: 'https://instagram.com/test',
    x_url: 'https://x.com/test',
    facebook_url: 'https://facebook.com/test',
    capital_amount: 10000000,
    contact_notes: '土日応相談',
    receiving_interest: 'urgent',
    receiving_interest_set_at: '2026-03-01T00:00:00Z',
    identity_verification_status: 'verified',
    anti_social_check_status: 'verified',
    anti_social_check_expires_at: null,
    referral_badge: 'gold',
    average_rating: 4.5,
    created_at: '2026-01-01T00:00:00Z',
    // Non-public fields
    contact_info: 'secret@example.com',
    referral_code: 'ABC123',
    construction_license_number: '123456',
    referral_count: 10,
    rejection_reason: null,
    status: 'active',
    updated_at: '2026-03-01T00:00:00Z',
  }

  it('maps company row to public search detail', () => {
    const result = buildUserDetailResponse(mockCompany)

    expect(result.company.id).toBe('cmp_TEST000000000000000001')
    expect(result.company.name).toBe('テスト建設株式会社')
    expect(result.company.websiteUrl).toBe('https://example.com')
    expect(result.company.instagramUrl).toBe('https://instagram.com/test')
    expect(result.company.xUrl).toBe('https://x.com/test')
    expect(result.company.facebookUrl).toBe('https://facebook.com/test')
    expect(result.company.capitalAmount).toBe(10000000)
    expect(result.company.contactNotes).toBe('土日応相談')
    expect(result.company.receivingInterest).toBe('urgent')
    expect(result.company.averageRating).toBe(4.5)
    expect(result.company.photoUrls).toEqual(['https://example.com/p1.jpg'])
  })

  it('excludes non-public company fields', () => {
    const result = buildUserDetailResponse(mockCompany)
    const company = result.company as Record<string, unknown>
    expect(company).not.toHaveProperty('contactInfo')
    expect(company).not.toHaveProperty('contact_info')
    expect(company).not.toHaveProperty('referralCode')
    expect(company).not.toHaveProperty('referral_code')
    expect(company).not.toHaveProperty('constructionLicenseNumber')
    expect(company).not.toHaveProperty('referralCount')
    expect(company).not.toHaveProperty('rejectionReason')
    expect(company).not.toHaveProperty('status')
  })

  it('handles null photo_urls', () => {
    const result = buildUserDetailResponse({ ...mockCompany, photo_urls: null })
    expect(result.company.photoUrls).toEqual([])
  })
})
