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

vi.mock('@/lib/ai/job-posting-description-draft', () => ({
  generateJobPostingDescriptionDraft: (...args: unknown[]) => mockGenerateDraft(...args),
  isJobPostingAiDraftConfigured: () => mockIsConfigured(),
}))

vi.mock('@/lib/auth/rate-limit', () => ({
  apiRateLimit: (...args: unknown[]) => mockApiRateLimit(...args),
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => supabaseMock,
}))

function makeRequest(body: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/job-postings/ai-draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/job-postings/ai-draft', () => {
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

    const { POST } = await import('@/app/api/job-postings/ai-draft/route')
    const response = await POST(makeRequest({ title: '施工管理' }))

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

    const { POST } = await import('@/app/api/job-postings/ai-draft/route')
    const response = await POST(makeRequest({ title: '施工管理' }))

    expect(response.status).toBe(503)
  })

  it('returns 403 when phone is not verified', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      company_id: 'cmp_1',
      phone_verified: false,
      role: 'admin',
    })

    const { POST } = await import('@/app/api/job-postings/ai-draft/route')
    const response = await POST(makeRequest({ title: '施工管理' }))

    expect(response.status).toBe(403)
  })

  it('returns 400 when title is missing', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      company_id: 'cmp_1',
      phone_verified: true,
      role: 'admin',
    })

    const { POST } = await import('@/app/api/job-postings/ai-draft/route')
    const response = await POST(makeRequest({ title: '' }))

    expect(response.status).toBe(400)
  })

  it('returns 403 for non-active companies', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      company_id: 'cmp_1',
      phone_verified: true,
      role: 'admin',
    })
    supabaseMock.single.mockResolvedValue({
      data: { name: '円陣建設', status: 'provisional' },
      error: null,
    })

    const { POST } = await import('@/app/api/job-postings/ai-draft/route')
    const response = await POST(makeRequest({ title: '施工管理' }))

    expect(response.status).toBe(403)
  })

  it('returns 429 when company daily rate limit is exceeded', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      company_id: 'cmp_1',
      phone_verified: true,
      role: 'admin',
    })
    mockCheckRateLimit.mockReturnValue(false)

    const { POST } = await import('@/app/api/job-postings/ai-draft/route')
    const response = await POST(makeRequest({ title: '施工管理' }))

    expect(response.status).toBe(429)
  })

  it('returns generated description on success', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      company_id: 'cmp_1',
      phone_verified: true,
      role: 'admin',
    })
    mockGenerateDraft.mockResolvedValue('AI生成された仕事内容です。')

    const { POST } = await import('@/app/api/job-postings/ai-draft/route')
    const response = await POST(
      makeRequest({
        title: '施工管理',
        state: '東京都',
      }),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      description: 'AI生成された仕事内容です。',
    })
    expect(mockGenerateDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        companyName: '円陣建設',
        title: '施工管理',
        state: '東京都',
      }),
    )
  })
})
