// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

// --- Mocks ---

const mockNotFound = vi.fn()
vi.mock('next/navigation', () => ({
  notFound: () => {
    mockNotFound()
    throw new Error('NEXT_NOT_FOUND')
  },
}))

// Queue-based Supabase mock
let resolveQueue: Array<{ data: unknown; error: unknown }> = []
let resolveIndex = 0

function queueResponse(resp: { data: unknown; error: unknown }) {
  resolveQueue.push(resp)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = [
  'from', 'select', 'eq', 'neq', 'order', 'limit',
]
chainMethods.forEach((method) => {
  mockSupabaseChain[method] = vi.fn(() => mockSupabaseChain)
})

mockSupabaseChain.single = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockSupabaseChain,
}))

// Import after mocks
import { fetchPublicCompany } from '@/lib/public/company'

beforeEach(() => {
  vi.clearAllMocks()
  resolveQueue = []
  resolveIndex = 0
})

describe('fetchPublicCompany', () => {
  const validId = 'cmp_7Ks9mRtXvL2nQpW4jH6bYa'

  it('returns company data for valid active company', async () => {
    const mockCompany = {
      id: validId,
      name: 'テスト建設',
      address: '東京都',
      strengths: '丁寧な施工',
      specialties: '木造住宅',
      logo_url: null,
      photo_urls: [],
      average_rating: 4.5,
      identity_verification_status: 'verified',
      anti_social_check_status: 'none',
      referral_badge: null,
    }
    queueResponse({ data: mockCompany, error: null })

    const result = await fetchPublicCompany(validId)
    expect(result).toEqual(mockCompany)
    expect(mockSupabaseChain.from).toHaveBeenCalledWith('companies')
    expect(mockSupabaseChain.select).toHaveBeenCalledWith(
      'id, name, address, strengths, specialties, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, anti_social_check_expires_at, referral_badge'
    )
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('id', validId)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'active')
  })

  it('returns null for invalid ID format', async () => {
    const result = await fetchPublicCompany('invalid_id')
    expect(result).toBeNull()
    // Should not even query the DB
    expect(mockSupabaseChain.from).not.toHaveBeenCalled()
  })

  it('returns null for wrong prefix', async () => {
    const result = await fetchPublicCompany('prj_7Ks9mRtXvL2nQpW4jH6bYa')
    expect(result).toBeNull()
    expect(mockSupabaseChain.from).not.toHaveBeenCalled()
  })

  it('returns null when company not found in DB', async () => {
    queueResponse({ data: null, error: { message: 'not found' } })

    const result = await fetchPublicCompany(validId)
    expect(result).toBeNull()
  })

  it('returns null for non-active company (filtered by query)', async () => {
    // The query has .eq('status', 'active'), so non-active companies won't return
    queueResponse({ data: null, error: { message: 'not found' } })

    const result = await fetchPublicCompany(validId)
    expect(result).toBeNull()
  })
})
