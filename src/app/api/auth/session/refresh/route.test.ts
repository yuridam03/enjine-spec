/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetCurrentUser = vi.fn()
const mockGetLatestUserRecord = vi.fn()
const mockSignSessionForUser = vi.fn()

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
  getLatestUserRecord: (...args: unknown[]) => mockGetLatestUserRecord(...args),
  signSessionForUser: (...args: unknown[]) => mockSignSessionForUser(...args),
  clearSessionCookie: vi.fn((response) => {
    response.cookies.set('enjine_session', '', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    })
    return response
  }),
  buildSessionRefreshPath: (source: string) =>
    `/api/auth/session/refresh?source=${source}&next=%2Fdashboard`,
}))

vi.mock('@/lib/auth/jwt', () => ({
  JWT_COOKIE_NAME: 'enjine_session',
  cookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 604800,
  },
}))

describe('GET /api/auth/session/refresh', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    mockGetLatestUserRecord.mockReset()
    mockSignSessionForUser.mockReset()
    mockSignSessionForUser.mockResolvedValue('refreshed-session-token')
  })

  function createRequest(search = 'source=register&next=%2Fdashboard') {
    return new NextRequest(`http://localhost:3000/api/auth/session/refresh?${search}`)
  }

  it('returns 400 for an invalid source', async () => {
    const { GET } = await import('./route')

    const response = await GET(createRequest('source=nope&next=%2Fdashboard'))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: 'Invalid source' })
  })

  it('returns 400 for an invalid next target', async () => {
    const { GET } = await import('./route')

    const response = await GET(createRequest('source=register&next=%2Fcompany'))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: 'Invalid next' })
  })

  it('clears the session and redirects to login when unauthenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)
    const { GET } = await import('./route')

    const response = await GET(createRequest())

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://localhost:3000/auth/login')
    expect(response.cookies.get('enjine_session')?.value).toBe('')
  })

  it('refreshes a fully registered session back to dashboard', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_refresh',
      auth_provider: 'google',
    })
    mockGetLatestUserRecord.mockResolvedValue({
      id: 'usr_refresh',
      company_id: 'cmp_refresh',
      line_user_id: null,
      role: 'admin',
      phone_verified: true,
      phone_verified_at: '2026-04-07T00:00:00.000Z',
      phone_number: '09012345678',
      display_name: '山田 太郎',
      avatar_url: null,
    })

    const { GET } = await import('./route')
    const response = await GET(createRequest('source=dashboard&next=%2Fdashboard'))

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard')
    expect(mockSignSessionForUser).toHaveBeenCalledWith('google', expect.objectContaining({
      id: 'usr_refresh',
      company_id: 'cmp_refresh',
      role: 'admin',
    }))
    expect(response.cookies.get('enjine_session')?.value).toBe('refreshed-session-token')
  })

  it('redirects register callers to company setup when only company assignment is stale', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_refresh',
      auth_provider: 'line',
    })
    mockGetLatestUserRecord.mockResolvedValue({
      id: 'usr_refresh',
      company_id: null,
      line_user_id: 'U_line',
      role: 'member',
      phone_verified: true,
      phone_verified_at: '2026-04-07T00:00:00.000Z',
      phone_number: '09012345678',
      display_name: '山田 太郎',
      avatar_url: null,
    })

    const { GET } = await import('./route')
    const response = await GET(createRequest('source=register&next=%2Fdashboard'))

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://localhost:3000/auth/register')
    expect(response.cookies.get('enjine_session')?.value).toBe('refreshed-session-token')
  })

  it('redirects to reverify when the DB still requires phone verification', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_refresh',
      auth_provider: 'apple',
    })
    mockGetLatestUserRecord.mockResolvedValue({
      id: 'usr_refresh',
      company_id: null,
      line_user_id: null,
      role: 'member',
      phone_verified: false,
      phone_verified_at: null,
      phone_number: '09012345678',
      display_name: '山田 太郎',
      avatar_url: null,
    })

    const { GET } = await import('./route')
    const response = await GET(createRequest('source=reverify&next=%2Fdashboard'))

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://localhost:3000/auth/reverify')
    expect(response.cookies.get('enjine_session')?.value).toBe('refreshed-session-token')
  })

  it('clears the session when the users row is missing', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_refresh',
      auth_provider: 'google',
    })
    mockGetLatestUserRecord.mockResolvedValue(null)

    const { GET } = await import('./route')
    const response = await GET(createRequest())

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://localhost:3000/auth/login')
    expect(response.cookies.get('enjine_session')?.value).toBe('')
  })
})
