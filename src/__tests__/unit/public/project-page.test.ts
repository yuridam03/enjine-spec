// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

// --- Mocks ---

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

mockSupabaseChain.maybeSingle = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockSupabaseChain,
}))

// Import after mocks
import { fetchPublicProject, PUBLIC_PROJECT_SELECT } from '@/lib/public/project'

beforeEach(() => {
  vi.clearAllMocks()
  resolveQueue = []
  resolveIndex = 0
})

describe('fetchPublicProject', () => {
  const validId = 'prj_7Ks9mRtXvL2nQpW4jH6bYa'

  it('returns project data for valid published project', async () => {
    const mockProject = {
      id: validId,
      title: 'テスト案件',
      description: '作業内容',
      required_job_categories: ['大工'],
      required_headcount: 3,
      location: '東京都',
      start_date: '2026-04-01',
      end_date: '2026-06-30',
      compensation: '日当 25,000円',
      required_qualifications: [],
      required_experience_years: null,
      status: 'published',
      created_at: '2026-03-01T00:00:00Z',
      company: {
        id: 'cmp_7Ks9mRtXvL2nQpW4jH6bYa',
        name: 'テスト建設',
        address: '東京都',
        strengths: null,
        specialties: null,
        logo_url: null,
        average_rating: 4.0,
        identity_verification_status: 'none',
        anti_social_check_status: 'none',
        anti_social_check_expires_at: null,
        referral_badge: null,
      },
    }
    queueResponse({ data: mockProject, error: null })

    const result = await fetchPublicProject(validId)
    expect(result).toEqual(mockProject)
    expect(mockSupabaseChain.from).toHaveBeenCalledWith('projects')
    expect(mockSupabaseChain.select).toHaveBeenCalledWith(PUBLIC_PROJECT_SELECT)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('id', validId)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'published')
  })

  it('filters by company active status', async () => {
    queueResponse({ data: null, error: { message: 'not found' } })
    await fetchPublicProject(validId)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('companies.status', 'active')
  })

  it('returns null for invalid ID format', async () => {
    const result = await fetchPublicProject('invalid_id')
    expect(result).toBeNull()
    expect(mockSupabaseChain.from).not.toHaveBeenCalled()
  })

  it('returns null for wrong prefix', async () => {
    const result = await fetchPublicProject('cmp_7Ks9mRtXvL2nQpW4jH6bYa')
    expect(result).toBeNull()
    expect(mockSupabaseChain.from).not.toHaveBeenCalled()
  })

  it('returns null when project not found', async () => {
    queueResponse({ data: null, error: { message: 'not found' } })
    const result = await fetchPublicProject(validId)
    expect(result).toBeNull()
  })

  it('only queries published projects (not closed)', async () => {
    queueResponse({ data: null, error: { message: 'not found' } })
    await fetchPublicProject(validId)
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'published')
  })
})
