import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import RootLayout from './layout'

const mockHeaders = vi.fn()
const mockGetCurrentUser = vi.fn()

vi.mock('next/font/local', () => ({
  default: vi.fn(() => ({ variable: 'font-local' })),
}))

vi.mock('next/headers', () => ({
  headers: () => mockHeaders(),
}))

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

vi.mock('@/components/navigation/AuthenticatedUserHeader', () => ({
  default: ({ userId }: { userId: string }) => <div>user-header:{userId}</div>,
}))

vi.mock('@/components/attribution/AttributionTracker', () => ({
  AttributionTracker: () => <div>attribution-tracker</div>,
}))

describe('RootLayout', () => {
  it('shows purchase-orders navigation for verified users', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      phone_verified: true,
      company_id: null,
    })
    mockHeaders.mockResolvedValue(new Headers())
    const layout = await RootLayout({
      children: <div>content</div>,
    })

    render(layout)

    expect(screen.getByText('user-header:usr_1')).toBeInTheDocument()
  })

  it('mounts attribution tracker in the root layout', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      phone_verified: true,
      company_id: null,
    })
    mockHeaders.mockResolvedValue(new Headers())
    const layout = await RootLayout({
      children: <div>content</div>,
    })

    render(layout)

    expect(screen.getByText('attribution-tracker')).toBeInTheDocument()
  })

  it('does not show the app user header on admin routes', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      phone_verified: true,
      company_id: null,
    })
    mockHeaders.mockResolvedValue(new Headers([['x-admin-route', '1']]))

    const layout = await RootLayout({
      children: <div>content</div>,
    })

    render(layout)

    expect(screen.queryByText('user-header:usr_1')).not.toBeInTheDocument()
    expect(screen.getByText('attribution-tracker')).toBeInTheDocument()
  })

  it('does not mount attribution tracker after signup is already complete', async () => {
    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_1',
      phone_verified: true,
      company_id: 'cmp_1',
    })
    mockHeaders.mockResolvedValue(new Headers())

    const layout = await RootLayout({
      children: <div>content</div>,
    })

    render(layout)

    expect(screen.queryByText('attribution-tracker')).not.toBeInTheDocument()
  })
})
