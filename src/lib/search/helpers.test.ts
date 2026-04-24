import { describe, it, expect, vi } from 'vitest'
import { searchResultToResponse } from './helpers'

// Mock supabase admin client (required by module-level import)
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({}),
}))

describe('searchResultToResponse — verifiedBadgeCount', () => {
  it('maps verified_badge_count to verifiedBadgeCount', () => {
    const rpcResult = {
      companies: [
        {
          id: 'comp_001',
          name: 'Test Corp',
          address: '東京都',
          strengths: null,
          specialties: null,
          logo_url: null,
          photo_urls: [],
          receiving_interest: 'urgent',
          receiving_interest_set_at: '2026-01-01T00:00:00Z',
          identity_verification_status: 'verified',
          anti_social_check_status: 'none',
          anti_social_check_expires_at: null,
          referral_badge: null,
          average_rating: 4.5,
          created_at: '2026-01-01T00:00:00Z',
          verified_badge_count: 3,
          users: [],
        },
      ],
      total: 1,
    }

    const result = searchResultToResponse(rpcResult)
    expect(result.companies[0].verifiedBadgeCount).toBe(3)
  })

  it('defaults verifiedBadgeCount to 0 when not present', () => {
    const rpcResult = {
      companies: [
        {
          id: 'comp_002',
          name: 'No Badge Corp',
          address: '大阪府',
          strengths: null,
          specialties: null,
          logo_url: null,
          photo_urls: [],
          receiving_interest: 'if_timing',
          receiving_interest_set_at: '2026-01-01T00:00:00Z',
          identity_verification_status: 'none',
          anti_social_check_status: 'none',
          anti_social_check_expires_at: null,
          referral_badge: null,
          average_rating: 0,
          created_at: '2026-01-01T00:00:00Z',
          users: [],
        },
      ],
      total: 1,
    }

    const result = searchResultToResponse(rpcResult)
    expect(result.companies[0].verifiedBadgeCount).toBe(0)
  })

  it('handles empty result', () => {
    const result = searchResultToResponse({ companies: [], total: 0 })
    expect(result.companies).toEqual([])
    expect(result.total).toBe(0)
  })
})
