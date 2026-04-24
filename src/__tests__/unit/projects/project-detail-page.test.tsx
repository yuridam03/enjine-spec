// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  })
}))

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: vi.fn()
}))

const resolveQueue: Array<{ data: unknown; error: unknown }> = []
let resolveIndex = 0

function queueResponse(response: { data: unknown; error: unknown }) {
  resolveQueue.push(response)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = ['from', 'select', 'eq']
chainMethods.forEach((method) => {
  mockSupabaseChain[method] = vi.fn(() => mockSupabaseChain)
})

mockSupabaseChain.single = vi.fn(() => {
  const response = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(response)
})

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockSupabaseChain
}))

vi.mock('@/components/projects/ProjectDetail', () => ({
  ProjectDetail: () => null
}))

vi.mock('@/components/projects/PublicProjectDetail', () => ({
  PublicProjectDetail: () => null
}))

vi.mock('@/components/applications/ApplyButton', () => ({
  ApplyButton: () => null
}))

vi.mock('@/components/reviews/ReviewPrompt', () => ({
  ReviewPrompt: () => null
}))

vi.mock('@/components/public/PublicPageWrapper', () => ({
  PublicPageWrapper: ({ children }: { children: React.ReactNode }) => children
}))

vi.mock('@/components/public/ProjectPageContent', () => ({
  ProjectPageContent: () => null
}))

vi.mock('@/lib/public/project', () => ({
  fetchPublicProject: vi.fn()
}))

vi.mock('@/lib/seo/company', () => ({
  getBaseUrl: vi.fn(() => 'https://enjine.example.com')
}))

vi.mock('@/lib/seo/project', () => ({
  buildProjectMetadata: vi.fn(() => ({ title: '案件 | 建設円陣' })),
  buildProjectJsonLd: vi.fn(() => ({}))
}))

describe('ProjectDetailPage authenticated query', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue.length = 0
    resolveIndex = 0
  })

  it('requests anti_social_check_expires_at for the company profile data', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    vi.mocked(getCurrentUser).mockResolvedValue({
      user_id: 'usr_test000000000000000001',
      company_id: null,
      phone_verified: true
    } as never)

    queueResponse({
      data: {
        id: 'prj_TEST000000000000000001',
        company_id: 'cmp_TEST000000000000000001',
        created_by_user_id: 'usr_owner0000000000000001',
        title: '外壁塗装工事',
        description: '3階建てビルの外壁塗装作業。',
        required_job_categories: ['塗装工'],
        required_headcount: 5,
        location: '東京都新宿区',
        start_date: '2026-04-01',
        end_date: '2026-04-30',
        recruitment_deadline: null,
        building_type: null,
        construction_scope_new_or_renovation: null,
        construction_scope_private_or_public: null,
        payment_schedule: null,
        listing_paused: false,
        compensation: '日給18,000円',
        attachments: [],
        required_qualifications: ['足場の組立て等作業主任者'],
        required_experience_years: 3,
        status: 'published',
        rejection_reason: null,
        created_at: '2026-03-13T00:00:00Z',
        updated_at: '2026-03-13T00:00:00Z',
        company: {
          id: 'cmp_TEST000000000000000001',
          name: 'テスト建設株式会社',
          address: '東京都新宿区西新宿1-1-1',
          strengths: '高品質な施工',
          specialties: '外壁塗装',
          logo_url: 'https://example.com/logo.png',
          photo_urls: ['https://example.com/photo1.jpg'],
          average_rating: 4.5,
          identity_verification_status: 'verified',
          anti_social_check_status: 'verified',
          anti_social_check_expires_at: '2099-01-01T00:00:00.000Z',
          referral_badge: 'gold',
          business_category_large_codes: [],
          business_category_small_codes: [],
        }
      },
      error: null
    })

    const { default: ProjectDetailPage } = await import('@/app/projects/[id]/page')
    await ProjectDetailPage({
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
      searchParams: Promise.resolve({}),
    })

    expect(mockSupabaseChain.select).toHaveBeenCalledWith(
      expect.stringContaining('anti_social_check_expires_at'),
    )
    expect(mockSupabaseChain.select).toHaveBeenCalledWith(
      expect.stringContaining('business_category_large_codes'),
    )
  })

  it('passes resubmitted notice to own project detail view', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    vi.mocked(getCurrentUser).mockResolvedValue({
      user_id: 'usr_owner0000000000000001',
      company_id: 'cmp_TEST000000000000000001',
      phone_verified: true,
    } as never)

    queueResponse({
      data: {
        id: 'prj_TEST000000000000000001',
        company_id: 'cmp_TEST000000000000000001',
        created_by_user_id: 'usr_owner0000000000000001',
        title: '外壁塗装工事',
        description: '3階建てビルの外壁塗装作業。',
        required_job_categories: ['塗装工'],
        required_headcount: 5,
        location: '東京都新宿区',
        start_date: '2026-04-01',
        end_date: '2026-04-30',
        recruitment_deadline: null,
        building_type: null,
        construction_scope_new_or_renovation: null,
        construction_scope_private_or_public: null,
        payment_schedule: null,
        listing_paused: false,
        compensation: '日給18,000円',
        attachments: [],
        required_qualifications: ['足場の組立て等作業主任者'],
        required_experience_years: 3,
        status: 'under_review',
        rejection_reason: null,
        created_at: '2026-03-13T00:00:00Z',
        updated_at: '2026-03-13T00:00:00Z',
        company: {
          id: 'cmp_TEST000000000000000001',
          name: 'テスト建設株式会社',
          address: '東京都新宿区西新宿1-1-1',
          strengths: '高品質な施工',
          specialties: '外壁塗装',
          logo_url: 'https://example.com/logo.png',
          photo_urls: ['https://example.com/photo1.jpg'],
          average_rating: 4.5,
          identity_verification_status: 'verified',
          anti_social_check_status: 'verified',
          anti_social_check_expires_at: '2099-01-01T00:00:00.000Z',
          referral_badge: 'gold',
          business_category_large_codes: [],
          business_category_small_codes: [],
        },
      },
      error: null,
    })

    const { default: ProjectDetailPage } = await import('@/app/projects/[id]/page')
    const page = (await ProjectDetailPage({
      params: Promise.resolve({ id: 'prj_TEST000000000000000001' }),
      searchParams: Promise.resolve({ notice: 'resubmitted' }),
    })) as {
      props: { children: Array<{ props: Record<string, unknown> }> }
    }

    expect(page.props.children[0]?.props.notice).toBe('resubmitted')
  })
})
