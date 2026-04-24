import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { ReferralSection } from '@/components/company/ReferralSection'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

const defaultProps = {
  referralCode: 'REF12345',
  referralCount: 5,
  referralBadge: 'bronze' as const,
  companyId: 'comp_TEST0001',
  userRole: 'admin' as const,
}

describe('ReferralSection', () => {
  it('renders for admin with referral code', () => {
    render(<ReferralSection {...defaultProps} />)
    expect(screen.getByText('紹介コード')).toBeInTheDocument()
    expect(screen.getByDisplayValue('REF12345')).toBeInTheDocument()
  })

  it('renders LINE share button', () => {
    render(<ReferralSection {...defaultProps} />)
    expect(screen.getByText('LINEで紹介する')).toBeInTheDocument()
  })

  it('generates correct LINE share URL', () => {
    const mockOpen = vi.fn()
    vi.spyOn(window, 'open').mockImplementation(mockOpen)

    render(<ReferralSection {...defaultProps} />)
    const lineButton = screen.getByText('LINEで紹介する')
    lineButton.click()

    expect(mockOpen).toHaveBeenCalledTimes(1)
    const url = mockOpen.mock.calls[0][0] as string
    expect(url).toContain('https://line.me/R/share?text=')
    expect(url).toContain(encodeURIComponent('ref=REF12345'))

    mockOpen.mockRestore()
  })

  it('displays referral count', () => {
    render(<ReferralSection {...defaultProps} />)
    expect(screen.getByText(/5/)).toBeInTheDocument()
    expect(screen.getByText(/件/)).toBeInTheDocument()
  })

  it('displays referral badge when present', () => {
    render(<ReferralSection {...defaultProps} />)
    expect(screen.getByText('ブロンズ')).toBeInTheDocument()
  })

  it('shows no badge text when badge is null', () => {
    render(<ReferralSection {...defaultProps} referralBadge={null} referralCount={0} />)
    expect(screen.queryByText('ブロンズ')).not.toBeInTheDocument()
    expect(screen.queryByText('シルバー')).not.toBeInTheDocument()
    expect(screen.queryByText('ゴールド')).not.toBeInTheDocument()
  })

  it('shows silver badge', () => {
    render(<ReferralSection {...defaultProps} referralBadge="silver" referralCount={10} />)
    expect(screen.getByText('シルバー')).toBeInTheDocument()
  })

  it('shows gold badge', () => {
    render(<ReferralSection {...defaultProps} referralBadge="gold" referralCount={30} />)
    expect(screen.getByText('ゴールド')).toBeInTheDocument()
  })

  it('shows referral list link', () => {
    render(<ReferralSection {...defaultProps} />)
    const link = screen.getByText('紹介一覧を見る')
    expect(link).toBeInTheDocument()
    expect(link.closest('a')).toHaveAttribute('href', '/company/referrals')
  })

  it('does not render for member role', () => {
    const { container } = render(
      <ReferralSection {...defaultProps} userRole="member" />,
    )
    expect(container.firstChild).toBeNull()
  })
})
