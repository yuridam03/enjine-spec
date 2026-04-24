/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockRedirect = vi.fn()
const mockGetCurrentUser = vi.fn()

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    mockRedirect(url)
    throw new Error('NEXT_REDIRECT')
  },
}))

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode
    href: string
    [key: string]: unknown
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

import LoginPage from './page'

describe('LoginPage unlink notices', () => {
  beforeEach(() => {
    mockRedirect.mockReset()
    mockGetCurrentUser.mockReset()
    mockGetCurrentUser.mockResolvedValue(null)
  })

  it('shows a success notice after LINE unlink logs the user out', async () => {
    const component = await LoginPage({
      searchParams: Promise.resolve({ notice: 'line_unlinked' }),
    })

    render(component)

    expect(
      screen.getByText('LINEログインの認可を解除しました'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'LINEでログイン' }),
    ).toHaveAttribute('href', '/api/auth/line/login')
  })

  it('shows a dedicated unlink failure message', async () => {
    const component = await LoginPage({
      searchParams: Promise.resolve({ error: 'line_unlink_failed' }),
    })

    render(component)

    expect(
      screen.getByText('LINE連携の解除に失敗しました。時間をおいて再度お試しください'),
    ).toBeInTheDocument()
  })
})
