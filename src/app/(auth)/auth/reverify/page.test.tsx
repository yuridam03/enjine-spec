import { render, screen } from '@testing-library/react'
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

vi.mock('@/components/auth/AuthFlowLogoutButton', () => ({
  default: () => <div>auth-flow-logout-button</div>,
}))

vi.mock('./ReverifyForm', () => ({
  default: () => <div>reverify-form</div>,
}))

import ReverifyPage from './page'

describe('ReverifyPage', () => {
  beforeEach(() => {
    mockRedirect.mockReset()
    mockGetCurrentUser.mockReset()
    mockGetLatestUserRecord.mockReset()
  })

  it('renders the shared logout entrypoint for phone reverification', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_reverify',
      company_id: null,
      phone_verified: false,
    })

    mockGetLatestUserRecord.mockResolvedValue({
      id: 'usr_reverify',
      company_id: null,
      line_user_id: null,
      role: 'member',
      phone_verified: false,
      phone_verified_at: null,
      phone_number: '09012345678',
      display_name: '山田 太郎',
      avatar_url: null,
    })

    const page = await ReverifyPage()

    render(page)

    expect(screen.getByText('auth-flow-logout-button')).toBeInTheDocument()
    expect(screen.getByText('reverify-form')).toBeInTheDocument()
    expect(screen.getByText('090-****-5678')).toBeInTheDocument()
  })

  it('redirects stale verified sessions through the refresh route', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_reverify',
      company_id: null,
      phone_verified: false,
    })
    mockGetLatestUserRecord.mockResolvedValue({
      id: 'usr_reverify',
      company_id: 'cmp_reverify',
      line_user_id: null,
      role: 'member',
      phone_verified: true,
      phone_verified_at: '2026-04-07T00:00:00.000Z',
      phone_number: '09012345678',
      display_name: '山田 太郎',
      avatar_url: null,
    })

    await expect(ReverifyPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/api/auth/session/refresh?source=reverify&next=%2Fdashboard')
  })
})
