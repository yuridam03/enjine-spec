/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetCurrentUser = vi.fn()
const mockGenerateDraft = vi.fn()
const mockIsConfigured = vi.fn()
const mockCheckRateLimit = vi.fn()
const mockApiRateLimit = vi.fn()

function createSupabaseMock() {
  const select = vi.fn()
  const eq = vi.fn()
  const single = vi.fn()

  single.mockResolvedValue({
    data: {
      name: '円陣建設',
      status: 'active',
    },
    error: null,
  })
  eq.mockReturnValue({ single })
  select.mockReturnValue({ eq })

  return {
    from: vi.fn(() => ({ select })),
    select,
    eq,
    single,
  }
}

let supabaseMock = createSupabaseMock()

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

vi.mock('@/lib/ai/job-posting-title-draft', () => ({
  generateJobPostingTitleDraft: (...args: unknown[]) => mockGenerateDraft(...args),
  isJobPostingTitleDraftConfigured: () => mockIsConfigured(),
}))

vi.mock('@/lib/auth/rate-limit', () => ({
  apiRateLimit: (...args: unknown[]) => mockApiRateLimit(...args),
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => supabaseMock,
}))

function makeRequest(body: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/job-postings/ai-title', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/job-postings/ai-title', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    mockGenerateDraft.mockReset()
    mockIsConfigured.mockReset()
    mockCheckRateLimit.mockReset()
    mockApiRateLimit.mockReset()
    mockApiRateLimit.mockReturnValue(null)
    mockIsConfigured.mockReturnValue(true)
    mockCheckRateLimit.mockReturnValue(true)
    supabaseMock = createSupabaseMock()
  })

  it('returns 401 when unauthenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { POST } = await import('@/app/api/job-postings/ai-title/route')
    const response = await POST(makeRequest({ description: '施工管理・現場調整を担当' }))

    expect(response.status).toBe(401)
  })

  it('returns 503 when AI provider is not configured', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      company_id: 'cmp_1',
      phone_verified: true,
      role: 'admin',
    })
    mockIsConfigured.mockReturnValue(false)

    const { POST } = await import('@/app/api/job-postings/ai-title/route')
    const response = await POST(makeRequest({ description: '施工管理・現場調整を担当' }))

    expect(response.status).toBe(503)
  })

  it('returns 400 when all seed fields are missing', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      company_id: 'cmp_1',
      phone_verified: true,
      role: 'admin',
    })

    const { POST } = await import('@/app/api/job-postings/ai-title/route')
    const response = await POST(makeRequest({ description: '' }))

    expect(response.status).toBe(400)
  })

  it('returns 429 when company daily rate limit is exceeded', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      company_id: 'cmp_1',
      phone_verified: true,
      role: 'admin',
    })
    mockCheckRateLimit.mockReturnValue(false)

    const { POST } = await import('@/app/api/job-postings/ai-title/route')
    const response = await POST(makeRequest({ description: '施工管理・現場調整を担当' }))

    expect(response.status).toBe(429)
  })

  it('returns generated title on success', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      company_id: 'cmp_1',
      phone_verified: true,
      role: 'admin',
    })
    mockGenerateDraft.mockResolvedValue('施工管理スタッフ')

    const { POST } = await import('@/app/api/job-postings/ai-title/route')
    const response = await POST(
      makeRequest({
        jobType: 'full_time',
        description: '施工管理・現場調整を担当',
      }),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      title: '施工管理スタッフ',
    })
    expect(mockGenerateDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        companyName: '円陣建設',
        jobType: 'full_time',
        description: '施工管理・現場調整を担当',
      }),
    )
  })
})
