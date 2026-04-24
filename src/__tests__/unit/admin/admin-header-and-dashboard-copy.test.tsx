import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import AdminHeader from '@/components/admin/AdminHeader'

const navigationState = {
  pathname: '/admin'
}

vi.mock('next/navigation', () => ({
  usePathname: () => navigationState.pathname
}))

describe('AdminHeader', () => {
  beforeEach(() => {
    navigationState.pathname = '/admin'
  })

  it('shows the route-specific title for antisocial checks', () => {
    navigationState.pathname = '/admin/antisocial-checks'

    render(<AdminHeader adminName="運営 太郎" />)

    expect(screen.getByRole('heading', { level: 2, name: '反社チェック管理' })).toBeInTheDocument()
  })

  it('shows the route-specific title for badge applications', () => {
    navigationState.pathname = '/admin/badge-applications'

    render(<AdminHeader adminName="運営 太郎" />)

    expect(screen.getByRole('heading', { level: 2, name: 'バッジ申請管理' })).toBeInTheDocument()
  })

  it('keeps the mobile menu trigger hidden once the desktop sidebar is active', () => {
    render(<AdminHeader adminName="運営 太郎" />)

    expect(screen.getByRole('button', { name: 'メニューを開く' }).className).toContain('lg:hidden')
  })
})
