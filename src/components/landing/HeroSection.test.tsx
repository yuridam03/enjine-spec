import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { HeroSection } from './HeroSection'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

describe('HeroSection', () => {
  it('renders main copy', () => {
    render(<HeroSection />)
    expect(screen.getByText('建設業の仲間を、ここで見つけよう')).toBeInTheDocument()
  })

  it('renders sub copy', () => {
    render(<HeroSection />)
    expect(screen.getByText(/企業と職人をつなぐマッチングプラットフォーム/)).toBeInTheDocument()
  })

  it('renders primary CTA linking to /auth/login', () => {
    render(<HeroSection />)
    const cta = screen.getByText('LINEで無料登録')
    expect(cta.closest('a')).toHaveAttribute('href', '/auth/login')
  })

  it('renders secondary CTA linking to /companies', () => {
    render(<HeroSection />)
    const cta = screen.getByText('企業を探す')
    expect(cta.closest('a')).toHaveAttribute('href', '/companies')
  })

  it('uses font-serif for main heading', () => {
    render(<HeroSection />)
    const heading = screen.getByText('建設業の仲間を、ここで見つけよう')
    expect(heading.className).toContain('font-serif')
  })
})
