/**
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mockUserSingle = vi.fn()
const mockUserEq = vi.fn()
const mockUserSelect = vi.fn()
const mockProviderMaybeSingle = vi.fn()
const mockProviderEqProvider = vi.fn()
const mockProviderEqUser = vi.fn()
const mockProviderSelect = vi.fn()
const mockFrom = vi.fn()
const mockGetCurrentUser = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

vi.mock('@/lib/auth/rate-limit', () => ({
  checkRateLimit: vi.fn().mockReturnValue(true),
  getClientIp: vi.fn().mockReturnValue('127.0.0.1'),
}))

describe('LINE unlink start route', () => {
  beforeEach(() => {
    vi.stubEnv('LINE_CHANNEL_ID', 'test-channel-id')
    vi.stubEnv('LINE_CHANNEL_SECRET', 'test-channel-secret-that-is-long-enough-32ch')
    vi.stubEnv(
      'LINE_CALLBACK_URL',
      'http://localhost:3000/api/auth/line/callback',
    )
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-that-is-at-least-32-chars-long!')

    mockUserSingle.mockReset()
    mockUserEq.mockReset()
    mockUserSelect.mockReset()
    mockProviderMaybeSingle.mockReset()
    mockProviderEqProvider.mockReset()
    mockProviderEqUser.mockReset()
    mockProviderSelect.mockReset()
    mockFrom.mockReset()
    mockGetCurrentUser.mockReset()

    mockFrom.mockImplementation((table: string) => {
      if (table === 'users') {
        return { select: mockUserSelect }
      }

      if (table === 'user_auth_providers') {
        return { select: mockProviderSelect }
      }

      throw new Error(`Unexpected table: ${table}`)
    })
    mockUserSelect.mockReturnValue({ eq: mockUserEq })
    mockUserEq.mockReturnValue({ single: mockUserSingle })
    mockProviderSelect.mockReturnValue({ eq: mockProviderEqUser })
    mockProviderEqUser.mockReturnValue({ eq: mockProviderEqProvider })
    mockProviderEqProvider.mockReturnValue({
      maybeSingle: mockProviderMaybeSingle,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('returns 401 when unlink is requested without an authenticated session', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/auth/line/login/route')
    const request = new NextRequest(
      'http://localhost:3000/api/auth/line/login?intent=unlink',
    )

    const response = await GET(request)

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('returns 409 when the current user has no linked LINE account', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_current',
      auth_provider: 'google',
    })
    mockUserSingle.mockResolvedValue({
      data: { line_user_id: null },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/login/route')
    const request = new NextRequest(
      'http://localhost:3000/api/auth/line/login?intent=unlink',
    )

    const response = await GET(request)

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      error: 'LINE account is not linked',
    })
  })

  it('sets unlink cookies and redirects to LINE OAuth when the user is eligible', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_current',
      auth_provider: 'google',
    })
    mockUserSingle.mockResolvedValue({
      data: { line_user_id: 'U_line_current' },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: { provider_user_id: 'U_line_current' },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/login/route')
    const request = new NextRequest(
      'http://localhost:3000/api/auth/line/login?intent=unlink',
    )

    const response = await GET(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toContain(
      'https://access.line.me/oauth2/v2.1/authorize?',
    )

    const cookies = response.headers.getSetCookie()
    expect(
      cookies.some((cookie) => cookie.startsWith('line_oauth_state=')),
    ).toBe(true)
    expect(
      cookies.some((cookie) => cookie.startsWith('line_oauth_nonce=')),
    ).toBe(true)
    expect(
      cookies.some((cookie) => cookie.startsWith('line_oauth_intent=unlink')),
    ).toBe(true)
    expect(
      cookies.some((cookie) =>
        cookie.startsWith('line_oauth_unlink_context='),
      ),
    ).toBe(true)
  })

  it('returns 409 when the LINE provider mirror is inconsistent', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_current',
      auth_provider: 'google',
    })
    mockUserSingle.mockResolvedValue({
      data: { line_user_id: 'U_line_users' },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: { provider_user_id: 'U_line_provider' },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/login/route')
    const request = new NextRequest(
      'http://localhost:3000/api/auth/line/login?intent=unlink',
    )

    const response = await GET(request)

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      error: 'LINE provider link is inconsistent',
    })
  })

  it('returns 401 when link is requested without an authenticated session', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const { GET } = await import('@/app/api/auth/line/login/route')
    const request = new NextRequest(
      'http://localhost:3000/api/auth/line/login?intent=link',
    )

    const response = await GET(request)

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('sets link cookies and redirects to LINE OAuth when the user is eligible', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_current',
      auth_provider: 'google',
    })
    mockUserSingle.mockResolvedValue({
      data: { line_user_id: null },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/login/route')
    const request = new NextRequest(
      'http://localhost:3000/api/auth/line/login?intent=link',
    )

    const response = await GET(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toContain(
      'https://access.line.me/oauth2/v2.1/authorize?',
    )

    const cookies = response.headers.getSetCookie()
    expect(
      cookies.some((cookie) => cookie.startsWith('line_oauth_state=')),
    ).toBe(true)
    expect(
      cookies.some((cookie) => cookie.startsWith('line_oauth_nonce=')),
    ).toBe(true)
    expect(
      cookies.some((cookie) => cookie.startsWith('line_oauth_intent=link')),
    ).toBe(true)
    expect(
      cookies.some((cookie) => cookie.startsWith('line_oauth_link_context=')),
    ).toBe(true)
  })

  it('returns 409 when link is requested for an already linked user', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_current',
      auth_provider: 'google',
    })
    mockUserSingle.mockResolvedValue({
      data: { line_user_id: 'U_line_current' },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: { provider_user_id: 'U_line_current' },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/login/route')
    const request = new NextRequest(
      'http://localhost:3000/api/auth/line/login?intent=link',
    )

    const response = await GET(request)

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      error: 'LINE account is already linked',
    })
  })
})
