/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockRedirect = vi.fn()
const mockGetCurrentUser = vi.fn()
const mockGetLatestUserRecord = vi.fn()

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    mockRedirect(url)
    throw new Error('NEXT_REDIRECT')
  },
}))

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
  getLatestUserRecord: () => mockGetLatestUserRecord(),
  buildSessionRefreshPath: (source: string) =>
    `/api/auth/session/refresh?source=${source}&next=%2Fdashboard`,
}))

import DashboardPage from './page'

describe('DashboardPage', () => {
  beforeEach(() => {
    mockRedirect.mockReset()
    mockGetCurrentUser.mockReset()
    mockGetLatestUserRecord.mockReset()
  })

  it('redirects unauthenticated users to /auth/login', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/auth/login')
  })

  it('redirects phone-unverified users to /auth/register', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'user_dashboard',
      company_id: null,
      auth_provider: 'google',
      line_user_id: null,
      role: 'member',
      phone_verified: false,
      phone_verified_at: null,
      iat: 0,
      exp: 0,
    })

    await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/auth/register')
  })

  it('redirects company-unassigned users to /auth/register', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'user_dashboard',
      company_id: null,
      auth_provider: 'google',
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: Date.now(),
      iat: 0,
      exp: 0,
    })
    mockGetLatestUserRecord.mockResolvedValue({
      id: 'user_dashboard',
      company_id: null,
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: '2026-04-07T00:00:00.000Z',
      phone_number: '09012345678',
      display_name: '山田 太郎',
      avatar_url: null,
    })

    await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/auth/register')
  })

  it('redirects stale company assignments through the refresh route', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'user_dashboard',
      company_id: null,
      auth_provider: 'google',
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: Date.now(),
      iat: 0,
      exp: 0,
    })
    mockGetLatestUserRecord.mockResolvedValue({
      id: 'user_dashboard',
      company_id: 'cmp_dashboard',
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: '2026-04-07T00:00:00.000Z',
      phone_number: '09012345678',
      display_name: '山田 太郎',
      avatar_url: null,
    })

    await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/api/auth/session/refresh?source=dashboard&next=%2Fdashboard')
  })

  it('redirects fully registered users to /company', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'user_dashboard',
      company_id: 'cmp_dashboard',
      auth_provider: 'google',
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: Date.now(),
      iat: 0,
      exp: 0,
    })

    await expect(DashboardPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/company')
  })
})
