import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PublicFooter } from './PublicFooter'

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

describe('PublicFooter', () => {
  it('renders service logo', () => {
    render(<PublicFooter />)
    const logo = screen.getByRole('link', { name: '建設円陣' })
    expect(logo).toHaveAttribute('href', '/')
    expect(screen.getByAltText('建設円陣')).toHaveAttribute('src', '/brand/kensetsu-enjin-logo.webp')
  })

  it('renders service description', () => {
    render(<PublicFooter />)
    expect(screen.getByText(/建設業界/)).toBeInTheDocument()
  })

  it('links to the published terms and privacy pages', () => {
    render(<PublicFooter />)
    const termsLink = screen.getByRole('link', { name: '利用規約' })
    const privacyLink = screen.getByRole('link', { name: 'プライバシーポリシー' })

    expect(termsLink).toHaveAttribute('href', '/terms')
    expect(privacyLink).toHaveAttribute('href', '/privacypolicy')
    expect(termsLink).toHaveClass('inline-flex', 'min-h-[44px]', 'items-center')
    expect(privacyLink).toHaveClass('inline-flex', 'min-h-[44px]', 'items-center')
  })

  it('renders CTA button', () => {
    render(<PublicFooter />)
    const cta = screen.getByRole('link', { name: '無料で登録する' })
    expect(cta).toHaveAttribute('href', '/auth/login')
    expect(cta).toHaveClass('inline-flex', 'min-h-[44px]', 'items-center')
  })

  it('renders copyright', () => {
    render(<PublicFooter />)
    expect(screen.getByText(/©/)).toBeInTheDocument()
  })
})
