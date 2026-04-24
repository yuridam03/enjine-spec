import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import AuthenticatedUserHeader, {
  shouldHideAuthenticatedUserHeader,
} from './AuthenticatedUserHeader'

const { mockRefresh, mockPush, mockUsePathname } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  mockPush: vi.fn(),
  mockUsePathname: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  usePathname: mockUsePathname,
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}))

vi.mock('@/components/notifications/NotificationBell', () => ({
  default: ({ userId }: { userId: string }) => <div>bell:{userId}</div>,
}))

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    prefetch,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean }) => (
    <a href={href} data-prefetch={String(prefetch)} {...props}>
      {children}
    </a>
  ),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

describe('AuthenticatedUserHeader', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the authenticated user navigation on non-admin routes', () => {
    mockUsePathname.mockReturnValue('/company')

    render(<AuthenticatedUserHeader userId="usr_1" />)

    expect(screen.getByRole('link', { name: '自社案件' }).getAttribute('href')).toBe('/projects')
    expect(screen.getByRole('link', { name: '自社求人' }).getAttribute('href')).toBe('/job-postings')
    expect(screen.getByRole('link', { name: '公開求人' }).getAttribute('href')).toBe('/jobs')
    expect(screen.getByRole('link', { name: '企業を探す' }).getAttribute('href')).toBe('/search')
    expect(screen.getByRole('link', { name: '案件を探す' }).getAttribute('href')).toBe('/projects/search')
    expect(screen.getByRole('link', { name: '発注書管理' }).getAttribute('href')).toBe('/purchase-orders')
    expect(screen.getByRole('link', { name: '自社案件' })).toHaveAttribute('data-prefetch', 'false')
    expect(screen.getByRole('link', { name: '発注書管理' })).toHaveAttribute('data-prefetch', 'false')
    expect(screen.getByRole('button', { name: 'ログアウト' })).toBeInTheDocument()
    expect(screen.getByText('bell:usr_1')).toBeInTheDocument()
  })

  it('does not render on admin routes', () => {
    mockUsePathname.mockReturnValue('/admin/companies')

    render(<AuthenticatedUserHeader userId="usr_1" />)

    expect(screen.queryByRole('link', { name: '発注書管理' })).not.toBeInTheDocument()
  })

  it('does not render on register and reverify routes', () => {
    mockUsePathname.mockReturnValue('/auth/register')

    const { rerender } = render(<AuthenticatedUserHeader userId="usr_1" />)

    expect(screen.queryByRole('button', { name: 'ログアウト' })).not.toBeInTheDocument()

    mockUsePathname.mockReturnValue('/auth/reverify')
    rerender(<AuthenticatedUserHeader userId="usr_1" />)

    expect(screen.queryByRole('button', { name: 'ログアウト' })).not.toBeInTheDocument()
  })

  it('toggles the mobile navigation drawer with 44px icon targets', () => {
    mockUsePathname.mockReturnValue('/company')

    render(<AuthenticatedUserHeader userId="usr_1" />)

    const openButton = screen.getByRole('button', { name: 'メニューを開く' })
    expect(openButton.className).toContain('min-h-11')
    expect(openButton.className).toContain('min-w-11')

    fireEvent.click(openButton)

    const mobileNav = screen.getByTestId('authenticated-mobile-nav')
    const closeButton = within(mobileNav).getByRole('button', {
      name: 'メニューを閉じる',
    })

    expect(closeButton.className).toContain('min-h-11')
    expect(closeButton.className).toContain('min-w-11')
    expect(within(mobileNav).getByRole('link', { name: '自社案件' }).getAttribute('href')).toBe('/projects')
    expect(within(mobileNav).getByRole('link', { name: '自社求人' }).getAttribute('href')).toBe('/job-postings')
    expect(within(mobileNav).getByRole('link', { name: '公開求人' }).getAttribute('href')).toBe('/jobs')
    expect(within(mobileNav).getByRole('link', { name: '企業を探す' }).getAttribute('href')).toBe('/search')
    expect(within(mobileNav).getByRole('link', { name: '案件を探す' }).getAttribute('href')).toBe('/projects/search')
    expect(within(mobileNav).getByRole('link', { name: 'メッセージ' })).toHaveAttribute(
      'data-prefetch',
      'false'
    )

    fireEvent.click(closeButton)

    expect(screen.queryByTestId('authenticated-mobile-nav')).not.toBeInTheDocument()
  })

  it('restores a pre-existing body scroll lock after closing the drawer', () => {
    mockUsePathname.mockReturnValue('/projects')
    document.body.style.overflow = 'hidden'

    render(<AuthenticatedUserHeader userId="usr_1" />)

    fireEvent.click(screen.getByRole('button', { name: 'メニューを開く' }))
    expect(document.body.style.overflow).toBe('hidden')

    const mobileNav = screen.getByTestId('authenticated-mobile-nav')
    fireEvent.click(within(mobileNav).getByRole('button', { name: 'メニューを閉じる' }))
    expect(document.body.style.overflow).toBe('hidden')

    document.body.style.overflow = ''
  })

  it('logs out from the desktop header and redirects to /auth/login', async () => {
    mockUsePathname.mockReturnValue('/projects')
    mockFetch.mockResolvedValueOnce({ ok: true })

    render(<AuthenticatedUserHeader userId="usr_1" />)

    fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
    })
    expect(mockPush).toHaveBeenCalledWith('/auth/login')
    expect(mockRefresh).toHaveBeenCalled()
  })

  it('shows an error when desktop logout fails', async () => {
    mockUsePathname.mockReturnValue('/projects')
    mockFetch.mockResolvedValueOnce({ ok: false })

    render(<AuthenticatedUserHeader userId="usr_1" />)

    fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }))

    await waitFor(() => {
      expect(
        screen.getByText('ログアウトに失敗しました。時間をおいて再度お試しください。'),
      ).toBeInTheDocument()
    })
  })

  it('closes the mobile drawer after successful logout', async () => {
    mockUsePathname.mockReturnValue('/projects')
    mockFetch.mockResolvedValueOnce({ ok: true })

    render(<AuthenticatedUserHeader userId="usr_1" />)

    fireEvent.click(screen.getByRole('button', { name: 'メニューを開く' }))
    const mobileNav = screen.getByTestId('authenticated-mobile-nav')
    fireEvent.click(within(mobileNav).getByRole('button', { name: 'ログアウト' }))

    await waitFor(() => {
      expect(screen.queryByTestId('authenticated-mobile-nav')).not.toBeInTheDocument()
    })
    expect(mockPush).toHaveBeenCalledWith('/auth/login')
    expect(mockRefresh).toHaveBeenCalled()
  })

  it('keeps the mobile drawer open and clears the error when reopened after logout failure', async () => {
    mockUsePathname.mockReturnValue('/projects')
    mockFetch.mockResolvedValueOnce({ ok: false })

    render(<AuthenticatedUserHeader userId="usr_1" />)

    fireEvent.click(screen.getByRole('button', { name: 'メニューを開く' }))
    fireEvent.click(
      within(screen.getByTestId('authenticated-mobile-nav')).getByRole('button', {
        name: 'ログアウト',
      }),
    )

    await waitFor(() => {
      expect(screen.getByTestId('authenticated-mobile-nav')).toBeInTheDocument()
      expect(
        within(screen.getByTestId('authenticated-mobile-nav')).getByText(
          'ログアウトに失敗しました。時間をおいて再度お試しください。',
        ),
      ).toBeInTheDocument()
    })

    fireEvent.click(
      within(screen.getByTestId('authenticated-mobile-nav')).getByRole('button', {
        name: 'メニューを閉じる',
      }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'メニューを開く' }))

    expect(
      within(screen.getByTestId('authenticated-mobile-nav')).queryByText(
        'ログアウトに失敗しました。時間をおいて再度お試しください。',
      ),
    ).not.toBeInTheDocument()
  })
})

describe('shouldHideAuthenticatedUserHeader', () => {
  it('hides admin root and nested admin paths', () => {
    expect(shouldHideAuthenticatedUserHeader('/admin')).toBe(true)
    expect(shouldHideAuthenticatedUserHeader('/admin/login')).toBe(true)
    expect(shouldHideAuthenticatedUserHeader('/admin/companies')).toBe(true)
  })

  it('keeps the header on user-facing paths', () => {
    expect(shouldHideAuthenticatedUserHeader('/projects')).toBe(false)
    expect(shouldHideAuthenticatedUserHeader('/company')).toBe(false)
    expect(shouldHideAuthenticatedUserHeader(null)).toBe(false)
  })

  it('hides registration routes', () => {
    expect(shouldHideAuthenticatedUserHeader('/auth/register')).toBe(true)
    expect(shouldHideAuthenticatedUserHeader('/auth/reverify')).toBe(true)
  })
})
