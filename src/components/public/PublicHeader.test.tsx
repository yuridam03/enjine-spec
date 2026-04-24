import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PublicHeader } from './PublicHeader'

vi.mock('next/image', () => ({
  default: ({ fill: _fill, sizes: _sizes, priority: _priority, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  ),
}))

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

describe('PublicHeader', () => {
  it('renders logo with link to home', () => {
    render(<PublicHeader />)
    const logo = screen.getByRole('link', { name: '建設円陣' })
    expect(logo).toHaveAttribute('href', '/')
    expect(logo).toHaveClass('inline-flex', 'min-h-[44px]', 'items-center')
    expect(screen.getByAltText('建設円陣')).toHaveAttribute('src', '/brand/kensetsu-enjin-logo.webp')
  })

  it('renders navigation links', () => {
    render(<PublicHeader />)
    expect(screen.getByText('企業一覧')).toBeInTheDocument()
    expect(screen.getByText('案件一覧')).toBeInTheDocument()
    expect(screen.getByText('求人一覧')).toBeInTheDocument()
  })

  it('renders CTA button linking to login', () => {
    render(<PublicHeader />)
    const cta = screen.getByText('無料で登録する')
    expect(cta.closest('a')).toHaveAttribute('href', '/auth/login')
  })

  it('toggles mobile menu on hamburger click', () => {
    render(<PublicHeader />)
    const hamburger = screen.getByLabelText('メニューを開く')
    fireEvent.click(hamburger)
    // After click, mobile menu should be visible
    const mobileNav = screen.getByTestId('mobile-nav')
    expect(mobileNav).toBeInTheDocument()
  })
})
