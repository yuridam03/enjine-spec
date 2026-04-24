import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

// --- Mocks ---

const mockRedirect = vi.fn()
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    mockRedirect(url)
    throw new Error('NEXT_REDIRECT')
  },
}))

let mockUser: { phone_verified: boolean; company_id: string | null } | null = null
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: vi.fn(() => Promise.resolve(mockUser)),
}))

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

// Import after mocks
import Home from '@/app/page'

describe('Landing Page (page.tsx)', () => {
  beforeEach(() => {
    mockUser = null
    mockRedirect.mockClear()
  })

  it('renders landing page for unauthenticated users', async () => {
    mockUser = null
    const Component = await Home()
    render(Component)
    expect(screen.getByText('建設業の仲間を、ここで見つけよう')).toBeInTheDocument()
  })

  it('renders all sections for unauthenticated users', async () => {
    mockUser = null
    const Component = await Home()
    render(Component)
    expect(screen.getByText('建設円陣の3つの特徴')).toBeInTheDocument()
    expect(screen.getByText('ご利用の流れ')).toBeInTheDocument()
    expect(screen.getByText('多くの建設企業に選ばれています')).toBeInTheDocument()
    expect(screen.getByText('今すぐ始めよう')).toBeInTheDocument()
  })

  it('redirects phone_verified user with company to /dashboard', async () => {
    mockUser = { phone_verified: true, company_id: 'cmp_123' }
    await expect(Home()).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/dashboard')
  })

  it('redirects phone_verified user without company to /auth/register', async () => {
    mockUser = { phone_verified: true, company_id: null }
    await expect(Home()).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/auth/register')
  })

  it('does not redirect non-verified user', async () => {
    mockUser = { phone_verified: false, company_id: null }
    const Component = await Home()
    render(Component)
    expect(mockRedirect).not.toHaveBeenCalled()
    expect(screen.getByText('建設業の仲間を、ここで見つけよう')).toBeInTheDocument()
  })

  it('renders bottom CTA with login link', async () => {
    mockUser = null
    const Component = await Home()
    render(Component)
    const ctaLinks = screen.getAllByText('LINEで無料登録')
    // One in HeroSection, one in bottom CTA
    expect(ctaLinks.length).toBeGreaterThanOrEqual(2)
    ctaLinks.forEach((link) => {
      expect(link.closest('a')).toHaveAttribute('href', '/auth/login')
    })
  })
})
