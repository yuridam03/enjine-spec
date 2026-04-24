/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  redirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT')
  }),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: vi.fn(),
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
  createAdminClient: () => mockSupabaseChain,
}))

vi.mock('@/components/job-postings/JobPostingDetail', () => ({
  JobPostingDetail: () => null,
}))

vi.mock('@/lib/ai/job-posting-description-draft', () => ({
  isJobPostingAiDraftConfigured: () => false,
}))

describe('JobPostingDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveQueue.length = 0
    resolveIndex = 0
  })

  it('passes resubmitted notice to own job posting detail view', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    vi.mocked(getCurrentUser).mockResolvedValue({
      user_id: 'usr_owner0000000000000001',
      company_id: 'cmp_TEST000000000000000001',
      phone_verified: true,
    } as never)

    queueResponse({
      data: {
        id: 'jpst_TEST000000000000000001',
        company_id: 'cmp_TEST000000000000000001',
        reference_number: 'JP-001',
        title: '公開中求人',
        description: '説明文',
        state: '東京都',
        city: '新宿区',
        station: '新宿駅',
        salary: '月給30万',
        salary_type: 'monthly',
        salary_min_amount: 300000,
        salary_max_amount: null,
        job_type: 'full_time',
        benefits: '社保完備',
        insurance: '雇用保険',
        prevent_smoke: '屋内禁煙',
        working_hours: '9-18時',
        holiday: '土日祝',
        contract_period: '期間なし',
        requirements: '普通免許',
        headcount: 2,
        education: null,
        trial_period: null,
        business_contents: null,
        job_information: null,
        image_urls: ['https://example.com/photo.jpg'],
        status: 'under_review',
        rejection_reason: null,
        published_at: '2026-04-01T00:00:00Z',
        expires_at: null,
        created_at: '2026-03-14T00:00:00Z',
        updated_at: '2026-03-14T00:00:00Z',
      },
      error: null,
    })

    queueResponse({
      data: {
        business_category_large_codes: [],
        business_category_small_codes: [],
      },
      error: null,
    })

    const { default: JobPostingDetailPage } = await import('@/app/job-postings/[id]/page')
    const page = (await JobPostingDetailPage({
      params: Promise.resolve({ id: 'jpst_TEST000000000000000001' }),
      searchParams: Promise.resolve({ notice: 'resubmitted' }),
    })) as { props: Record<string, unknown> }

    expect(page.props.notice).toBe('resubmitted')
  })
})
