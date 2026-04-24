import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { BadgeDisplay } from './BadgeDisplay'
import type { UnifiedBadgeInfo } from '@/types/domain'

// Helper to create a badge info object
function makeBadge(overrides: Partial<UnifiedBadgeInfo> & { badgeType: UnifiedBadgeInfo['badgeType'] }): UnifiedBadgeInfo {
  return {
    status: 'verified',
    verifiedAt: null,
    expiresAt: null,
    isExpired: false,
    isGracePeriod: false,
    ...overrides,
  }
}

describe('BadgeDisplay — Unified (new props)', () => {
  it('renders all 7 verified badges', () => {
    const badges: UnifiedBadgeInfo[] = [
      makeBadge({ badgeType: 'identity' }),
      makeBadge({ badgeType: 'corporate' }),
      makeBadge({ badgeType: 'construction_license' }),
      makeBadge({ badgeType: 'insurance' }),
      makeBadge({ badgeType: 'ccus' }),
      makeBadge({ badgeType: 'greensite' }),
      makeBadge({ badgeType: 'antisocial' }),
    ]
    render(<BadgeDisplay badges={badges} />)
    expect(screen.getByText('本人確認済')).toBeInTheDocument()
    expect(screen.getByText('法人確認済')).toBeInTheDocument()
    expect(screen.getByText('建設業許可')).toBeInTheDocument()
    expect(screen.getByText('保険加入')).toBeInTheDocument()
    expect(screen.getByText('CCUS登録')).toBeInTheDocument()
    expect(screen.getByText('グリーンサイト')).toBeInTheDocument()
    expect(screen.getByText('反社チェック済')).toBeInTheDocument()
  })

  it('only renders verified badges', () => {
    const badges: UnifiedBadgeInfo[] = [
      makeBadge({ badgeType: 'identity', status: 'verified' }),
      makeBadge({ badgeType: 'corporate', status: 'none' }),
      makeBadge({ badgeType: 'antisocial', status: 'pending' }),
    ]
    render(<BadgeDisplay badges={badges} />)
    expect(screen.getByText('本人確認済')).toBeInTheDocument()
    expect(screen.queryByText('法人確認済')).not.toBeInTheDocument()
    expect(screen.queryByText('反社チェック済')).not.toBeInTheDocument()
  })

  it('renders expired badges with grey styling', () => {
    const badges: UnifiedBadgeInfo[] = [
      makeBadge({ badgeType: 'insurance', status: 'verified', isExpired: true, isGracePeriod: true }),
    ]
    const { container } = render(<BadgeDisplay badges={badges} />)
    const span = container.querySelector('span')
    // Expired badges should use grey colors
    expect(span?.style.backgroundColor).toBe('rgb(240, 240, 240)') // #f0f0f0
  })

  it('hides badges past grace period (isGracePeriod=false, isExpired=true)', () => {
    const badges: UnifiedBadgeInfo[] = [
      makeBadge({ badgeType: 'ccus', status: 'verified', isExpired: true, isGracePeriod: false }),
    ]
    const { container } = render(<BadgeDisplay badges={badges} />)
    // Badge should not be rendered
    expect(screen.queryByText('CCUS登録')).not.toBeInTheDocument()
    expect(container.querySelector('span')).toBeNull()
  })

  it('returns null when no badges to display', () => {
    const badges: UnifiedBadgeInfo[] = [
      makeBadge({ badgeType: 'identity', status: 'none' }),
    ]
    const { container } = render(<BadgeDisplay badges={badges} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders badges in BADGE_DISPLAY_ORDER', () => {
    const badges: UnifiedBadgeInfo[] = [
      makeBadge({ badgeType: 'antisocial' }),
      makeBadge({ badgeType: 'identity' }),
      makeBadge({ badgeType: 'ccus' }),
    ]
    const { container } = render(<BadgeDisplay badges={badges} />)
    const spans = container.querySelectorAll('span')
    const labels = Array.from(spans).map(s => s.textContent)
    expect(labels.indexOf('本人確認済')).toBeLessThan(labels.indexOf('CCUS登録'))
    expect(labels.indexOf('CCUS登録')).toBeLessThan(labels.indexOf('反社チェック済'))
  })

  it('renders referral badge alongside unified badges', () => {
    const badges: UnifiedBadgeInfo[] = [
      makeBadge({ badgeType: 'identity' }),
    ]
    render(<BadgeDisplay badges={badges} referralBadge="gold" />)
    expect(screen.getByText('本人確認済')).toBeInTheDocument()
    expect(screen.getByText('紹介ゴールド')).toBeInTheDocument()
  })
})

describe('BadgeDisplay — Legacy props', () => {
  it('renders identity badge from legacy props', () => {
    render(
      <BadgeDisplay
        identityVerificationStatus="verified"
        antiSocialCheckStatus="none"
        referralBadge={null}
      />,
    )
    expect(screen.getByText('本人確認済')).toBeInTheDocument()
  })

  it('renders antisocial badge from legacy props when not expired', () => {
    const future = new Date(Date.now() + 86400000 * 60).toISOString()
    render(
      <BadgeDisplay
        identityVerificationStatus="none"
        antiSocialCheckStatus="verified"
        antiSocialCheckExpiresAt={future}
        referralBadge={null}
      />,
    )
    expect(screen.getByText('反社チェック済')).toBeInTheDocument()
  })

  it('shows expired antisocial badge as greyed out during grace period', () => {
    const recentPast = new Date(Date.now() - 86400000 * 10).toISOString() // 10 days ago
    const { container } = render(
      <BadgeDisplay
        identityVerificationStatus="none"
        antiSocialCheckStatus="verified"
        antiSocialCheckExpiresAt={recentPast}
        referralBadge={null}
      />,
    )
    expect(screen.getByText('反社チェック済')).toBeInTheDocument()
    const span = container.querySelector('span')
    expect(span?.style.backgroundColor).toBe('rgb(240, 240, 240)') // grey
  })

  it('hides antisocial badge past grace period', () => {
    const oldPast = new Date(Date.now() - 86400000 * 60).toISOString() // 60 days ago
    render(
      <BadgeDisplay
        identityVerificationStatus="none"
        antiSocialCheckStatus="verified"
        antiSocialCheckExpiresAt={oldPast}
        referralBadge={null}
      />,
    )
    expect(screen.queryByText('反社チェック済')).not.toBeInTheDocument()
  })

  it('renders referral badge with legacy props', () => {
    render(
      <BadgeDisplay
        identityVerificationStatus="none"
        antiSocialCheckStatus="none"
        referralBadge="silver"
      />,
    )
    expect(screen.getByText('紹介シルバー')).toBeInTheDocument()
  })

  it('returns null when no legacy badges to show', () => {
    const { container } = render(
      <BadgeDisplay
        identityVerificationStatus="none"
        antiSocialCheckStatus="none"
        referralBadge={null}
      />,
    )
    expect(container.firstChild).toBeNull()
  })
})
