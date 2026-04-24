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

vi.mock('@/components/auth/SmsVerificationForm', () => ({
  SmsVerificationForm: () => 'sms-verification-form',
}))

vi.mock('@/components/auth/CompanySetupFlow', () => ({
  CompanySetupFlow: ({ referralCode }: { referralCode?: string }) =>
    `company-setup-flow:${referralCode ?? 'none'}`,
}))

import RegisterPage from './page'

describe('RegisterPage', () => {
  beforeEach(() => {
    mockRedirect.mockReset()
    mockGetCurrentUser.mockReset()
    mockGetLatestUserRecord.mockReset()
  })

  it('redirects stale sessions through the refresh route when DB already has company_id', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_register',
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
      id: 'usr_register',
      company_id: 'cmp_existing',
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: '2026-04-07T00:00:00.000Z',
      phone_number: '09012345678',
      display_name: '山田 太郎',
      avatar_url: null,
    })

    await expect(
      RegisterPage({
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/api/auth/session/refresh?source=register&next=%2Fdashboard')
  })

  it('renders company setup flow with referralCode when user still has no company', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_register',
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
      id: 'usr_register',
      company_id: null,
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: '2026-04-07T00:00:00.000Z',
      phone_number: '09012345678',
      display_name: '山田 太郎',
      avatar_url: null,
    })

    const result = await RegisterPage({
      searchParams: Promise.resolve({ ref: 'REF123' }),
    })

    expect(result).toMatchObject({
      props: {
        referralCode: 'REF123',
      },
    })
  })

  it('redirects to refresh when the users row is missing', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_register',
      company_id: null,
      auth_provider: 'google',
      line_user_id: null,
      role: 'member',
      phone_verified: false,
      phone_verified_at: null,
      iat: 0,
      exp: 0,
    })
    mockGetLatestUserRecord.mockResolvedValue(null)

    await expect(
      RegisterPage({
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/api/auth/session/refresh?source=register&next=%2Fdashboard')
  })
})
