import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { CompanyListCard } from './CompanyListCard'

vi.mock('next/image', () => ({
  default: ({
    fill: _fill,
    sizes: _sizes,
    unoptimized: _unoptimized,
    ...props
  }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  )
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
  )
}))

const SUSPICIOUS_HEX = 'deadbeef'.repeat(8)

const mockCompany = {
  id: 'cmp_aaaaaaaaaaaaaaaaaaaaaa',
  name: 'テスト建設株式会社',
  address: '東京都新宿区',
  strengths: '丁寧な施工',
  specialties: '木造住宅',
  logo_url: null,
  average_rating: 4.5,
  identity_verification_status: 'verified',
  anti_social_check_status: 'verified',
  referral_badge: 'gold',
  updated_at: '2026-01-01T00:00:00Z'
}

describe('CompanyListCard', () => {
  it('renders company name', () => {
    render(<CompanyListCard company={mockCompany} />)
    expect(screen.getByText('テスト建設株式会社')).toBeInTheDocument()
  })

  it('renders address', () => {
    render(<CompanyListCard company={mockCompany} />)
    expect(screen.getByText('東京都新宿区')).toBeInTheDocument()
  })

  it('links to company detail page', () => {
    render(<CompanyListCard company={mockCompany} />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', '/companies/cmp_aaaaaaaaaaaaaaaaaaaaaa')
    expect(link).toHaveClass('max-w-full', 'overflow-hidden')
  })

  it('shows verification badge when verified', () => {
    render(<CompanyListCard company={mockCompany} />)
    expect(screen.getByText('本人確認済')).toBeInTheDocument()
  })

  it('shows anti-social badge when cleared', () => {
    render(
      <CompanyListCard
        company={{
          ...mockCompany,
          anti_social_check_status: 'cleared'
        }}
      />
    )
    expect(screen.getByText('NO反社')).toBeInTheDocument()
  })

  it('shows referral badge', () => {
    render(<CompanyListCard company={mockCompany} />)
    expect(screen.getByText('ゴールド紹介者')).toBeInTheDocument()
  })

  it('shows average rating', () => {
    render(<CompanyListCard company={mockCompany} />)
    expect(screen.getByText('4.5')).toBeInTheDocument()
  })

  it('truncates long specialties', () => {
    const longCompany = { ...mockCompany, specialties: 'あ'.repeat(100) }
    render(<CompanyListCard company={longCompany} />)
    // Should have truncation via CSS (line-clamp), text still in DOM
    const specialties = screen.getByText('あ'.repeat(100))
    expect(specialties).toBeInTheDocument()
    expect(specialties).toHaveClass('break-words')
  })

  it('replaces suspicious text with safe fallbacks', () => {
    render(
      <CompanyListCard
        company={{
          ...mockCompany,
          name: SUSPICIOUS_HEX,
          address: SUSPICIOUS_HEX,
          specialties: SUSPICIOUS_HEX
        }}
      />
    )

    expect(screen.getByText('企業情報')).toBeInTheDocument()
    expect(screen.getByText('所在地は確認中です')).toBeInTheDocument()
    expect(screen.queryByText(SUSPICIOUS_HEX)).not.toBeInTheDocument()
  })

  it('falls back to an initial badge when the logo fails to load', () => {
    render(
      <CompanyListCard
        company={{
          ...mockCompany,
          logo_url: 'https://abc.supabase.co/storage/v1/object/public/companies/logo.jpg'
        }}
      />
    )

    fireEvent.error(screen.getByAltText('テスト建設株式会社 ロゴ'))

    expect(screen.queryByAltText('テスト建設株式会社 ロゴ')).not.toBeInTheDocument()
    expect(screen.getByText('テ')).toBeInTheDocument()
  })
})
