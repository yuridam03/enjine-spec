import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import AdminShell from '@/components/admin/AdminShell'

const navigationState = {
  pathname: '/admin/companies'
}

const mockPush = vi.fn()
const mockRefresh = vi.fn()
const mediaQueryListeners = new Set<(event: MediaQueryListEvent) => void>()
let desktopMatches = false

vi.mock('next/navigation', () => ({
  usePathname: () => navigationState.pathname,
  useRouter: () => ({ push: mockPush, refresh: mockRefresh })
}))

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    className,
    onClick
  }: {
    children: React.ReactNode
    href: string
    className?: string
    onClick?: () => void
  }) => (
    <a href={href} className={className} onClick={onClick}>
      {children}
    </a>
  )
}))

function emitDesktopBreakpoint(matches: boolean) {
  desktopMatches = matches
  const event = { matches, media: '(min-width: 1024px)' } as MediaQueryListEvent
  for (const listener of mediaQueryListeners) {
    listener(event)
  }
}

describe('AdminShell', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    navigationState.pathname = '/admin/companies'
    desktopMatches = false
    mediaQueryListeners.clear()
    document.body.style.overflow = ''

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: desktopMatches,
      media: query,
      onchange: null,
      addEventListener: (_type: 'change', listener: (event: MediaQueryListEvent) => void) => {
        mediaQueryListeners.add(listener)
      },
      removeEventListener: (_type: 'change', listener: (event: MediaQueryListEvent) => void) => {
        mediaQueryListeners.delete(listener)
      },
      addListener: (listener: (event: MediaQueryListEvent) => void) => {
        mediaQueryListeners.add(listener)
      },
      removeListener: (listener: (event: MediaQueryListEvent) => void) => {
        mediaQueryListeners.delete(listener)
      },
      dispatchEvent: () => true
    }))
  })

  it('closes the mobile drawer when the layout switches to the desktop sidebar breakpoint', async () => {
    render(
      <AdminShell adminName="運営 太郎" adminEmail="admin@example.com">
        <div>content</div>
      </AdminShell>
    )

    const menuButton = screen.getByRole('button', { name: 'メニューを開く' })

    fireEvent.click(menuButton)

    expect(menuButton).toHaveAttribute('aria-label', 'メニューを閉じる')
    expect(menuButton).toHaveAttribute('aria-expanded', 'true')
    expect(document.body.style.overflow).toBe('hidden')

    act(() => {
      emitDesktopBreakpoint(true)
    })

    await waitFor(() => {
      expect(menuButton).toHaveAttribute('aria-label', 'メニューを開く')
      expect(menuButton).toHaveAttribute('aria-expanded', 'false')
    })
    await waitFor(() => {
      expect(document.body.style.overflow).toBe('')
    })
  })
})
