/**
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

function createSupabaseMock() {
  const calls: { table: string; method: string; args: unknown[] }[] = []
  let results: { data: unknown; error: unknown }[] = []
  let resultIndex = 0

  function nextResult() {
    const result = results[resultIndex] ?? { data: null, error: null }
    resultIndex++
    return result
  }

  const chainMethods = [
    'select',
    'insert',
    'update',
    'delete',
    'eq',
    'neq',
    'is',
    'gt',
    'limit',
    'order',
  ] as const

  function buildChain(table: string): Record<string, unknown> {
    const chain: Record<string, unknown> = {}
    for (const method of chainMethods) {
      chain[method] = (...args: unknown[]) => {
        calls.push({ table, method, args })
        return chain
      }
    }
    chain.single = async () => nextResult()
    chain.maybeSingle = async () => nextResult()
    chain.then = (resolve: (value: unknown) => void) => resolve(nextResult())
    return chain
  }

  const from = vi.fn((table: string) => buildChain(table))

  return {
    from,
    calls,
    setResults(next: { data: unknown; error: unknown }[]) {
      results = next
      resultIndex = 0
    },
    reset() {
      calls.length = 0
      results = []
      resultIndex = 0
      from.mockClear()
    },
  }
}

const supabaseMock = createSupabaseMock()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: supabaseMock.from,
  }),
}))

const mockGetCurrentUser = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

const mockCreateNotificationsForAdmins = vi.fn().mockResolvedValue(undefined)
vi.mock('@/lib/job-postings/notifications', () => ({
  createNotificationsForAdmins: (...args: unknown[]) =>
    mockCreateNotificationsForAdmins(...args),
}))

const TEST_USER_ID = 'usr_SEED000000000000000001'
const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const TEST_JOB_POSTING_ID = 'jpst_TEST000000000000000001'
const authenticatedUser = {
  user_id: TEST_USER_ID,
  company_id: TEST_COMPANY_ID,
  phone_verified: true,
  role: 'admin' as const,
}

const mockJobPostingRow = {
  id: TEST_JOB_POSTING_ID,
  company_id: TEST_COMPANY_ID,
  reference_number: 'JP-000001',
  title: 'テスト求人',
  description: '仕事内容の説明',
  state: '東京都',
  city: '渋谷区',
  station: '渋谷駅',
  salary: '月給300,000円',
  salary_type: 'monthly',
  salary_min_amount: 300000,
  salary_max_amount: null,
  job_type: 'full_time',
  benefits: '社会保険完備',
  insurance: '雇用保険、労災保険',
  prevent_smoke: '屋内禁煙',
  working_hours: '9:00-18:00',
  holiday: '土日祝',
  contract_period: '期間の定めなし',
  requirements: '要普通免許',
  headcount: 3,
  education: '不問',
  trial_period: '3ヶ月',
  business_contents: '建設事業',
  job_information: '職場の雰囲気が良い',
  image_urls: ['https://storage.test/image.jpg'],
  status: 'published',
  rejection_reason: null,
  published_at: '2026-04-01T00:00:00Z',
  expires_at: null,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T00:00:00Z',
}

const mockActiveCompany = { status: 'active' }
const mockProvisionalCompany = { status: 'provisional' }

function createPatchRequest(id: string, body: object) {
  return new NextRequest(`http://localhost:3000/api/job-postings/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('PATCH /api/job-postings/[id]', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    mockCreateNotificationsForAdmins.mockClear()
    supabaseMock.reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('resubmits published job posting when user-visible content changes', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    const resubmitted = {
      ...mockJobPostingRow,
      title: '新しい求人タイトル',
      status: 'under_review',
    }
    supabaseMock.setResults([
      { data: mockJobPostingRow, error: null },
      { data: mockActiveCompany, error: null },
      { data: resubmitted, error: null },
    ])

    const { PATCH } = await import('@/app/api/job-postings/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_JOB_POSTING_ID, { title: '新しい求人タイトル' }),
      { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) },
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.jobPosting.status).toBe('under_review')
    expect(data.editResult).toBe('resubmitted')
    expect(mockCreateNotificationsForAdmins).toHaveBeenCalledTimes(1)
  })

  it('keeps published job posting as-is on noop save', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockJobPostingRow, error: null },
      { data: mockActiveCompany, error: null },
    ])

    const { PATCH } = await import('@/app/api/job-postings/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_JOB_POSTING_ID, { title: mockJobPostingRow.title }),
      { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) },
    )

    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.jobPosting.status).toBe('published')
    expect(data.editResult).toBe('noop')
    expect(mockCreateNotificationsForAdmins).not.toHaveBeenCalled()
    expect(
      supabaseMock.calls.some((call) => call.table === 'job_postings' && call.method === 'update')
    ).toBe(false)
  })

  it('rejects direct imageUrls payload for published job postings', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockJobPostingRow, error: null },
      { data: mockActiveCompany, error: null },
    ])

    const { PATCH } = await import('@/app/api/job-postings/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_JOB_POSTING_ID, {
        imageUrls: ['https://storage.test/updated.jpg'],
      }),
      { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) },
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.errorCode).toBe('PUBLISHED_ASSET_EDIT_UNSUPPORTED')
  })

  it('returns 403 when published resubmission company is not active', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockJobPostingRow, error: null },
      { data: mockProvisionalCompany, error: null },
    ])

    const { PATCH } = await import('@/app/api/job-postings/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_JOB_POSTING_ID, { title: '新しい求人タイトル' }),
      { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) },
    )

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.errorCode).toBe('VALIDATION_FAILED')
  })

  it('returns 409 when published job posting status changed before update', async () => {
    mockGetCurrentUser.mockResolvedValue(authenticatedUser)
    supabaseMock.setResults([
      { data: mockJobPostingRow, error: null },
      { data: mockActiveCompany, error: null },
      { data: null, error: null },
    ])

    const { PATCH } = await import('@/app/api/job-postings/[id]/route')
    const response = await PATCH(
      createPatchRequest(TEST_JOB_POSTING_ID, { title: '新しい求人タイトル' }),
      { params: Promise.resolve({ id: TEST_JOB_POSTING_ID }) },
    )

    expect(response.status).toBe(409)
    const data = await response.json()
    expect(data.errorCode).toBe('STATUS_CHANGED')
  })
})
