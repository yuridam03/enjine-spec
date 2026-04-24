import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PublicPageWrapper } from './PublicPageWrapper'

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

describe('PublicPageWrapper', () => {
  it('renders children between header and footer', () => {
    render(
      <PublicPageWrapper>
        <div data-testid="child-content">Test Content</div>
      </PublicPageWrapper>
    )
    expect(screen.getByTestId('child-content')).toBeInTheDocument()
    // Header logo
    expect(screen.getAllByText('建設円陣').length).toBeGreaterThanOrEqual(1)
  })

  it('renders header and footer', () => {
    render(
      <PublicPageWrapper>
        <p>Content</p>
      </PublicPageWrapper>
    )
    // Header CTA
    const ctas = screen.getAllByText('無料で登録する')
    expect(ctas.length).toBeGreaterThanOrEqual(2) // header + footer
  })
})
