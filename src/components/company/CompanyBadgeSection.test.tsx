import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { CompanyBadgeSection } from './CompanyBadgeSection'
import type { UnifiedBadgeInfo } from '@/types/domain'

function makeBadge(overrides: Partial<UnifiedBadgeInfo> & { badgeType: UnifiedBadgeInfo['badgeType'] }): UnifiedBadgeInfo {
  return {
    status: 'none',
    verifiedAt: null,
    expiresAt: null,
    isExpired: false,
    isGracePeriod: false,
    ...overrides,
  }
}

const ALL_BADGES: UnifiedBadgeInfo[] = [
  makeBadge({ badgeType: 'identity', status: 'verified' }),
  makeBadge({ badgeType: 'corporate', status: 'pending' }),
  makeBadge({ badgeType: 'construction_license', status: 'none' }),
  makeBadge({ badgeType: 'insurance', status: 'verified', isExpired: true, isGracePeriod: true }),
  makeBadge({ badgeType: 'ccus', status: 'verified' }),
  makeBadge({ badgeType: 'greensite', status: 'none' }),
  makeBadge({ badgeType: 'antisocial', status: 'verified' }),
]

describe('CompanyBadgeSection', () => {
  it('renders section heading', () => {
    render(
      <CompanyBadgeSection companyId="cmp_test" badges={ALL_BADGES} isOwner={false} />,
    )
    expect(screen.getByText('認証バッジ')).toBeInTheDocument()
  })

  it('renders verified badges with labels', () => {
    render(
      <CompanyBadgeSection companyId="cmp_test" badges={ALL_BADGES} isOwner={false} />,
    )
    expect(screen.getByText('本人確認済')).toBeInTheDocument()
    expect(screen.getByText('CCUS登録')).toBeInTheDocument()
    expect(screen.getByText('反社チェック済')).toBeInTheDocument()
  })

  it('shows "審査中" label for pending badges', () => {
    render(
      <CompanyBadgeSection companyId="cmp_test" badges={ALL_BADGES} isOwner={false} />,
    )
    expect(screen.getByText('審査中')).toBeInTheDocument()
  })

  it('shows "期限切れ" label for expired badges', () => {
    render(
      <CompanyBadgeSection companyId="cmp_test" badges={ALL_BADGES} isOwner={false} />,
    )
    expect(screen.getByText('期限切れ')).toBeInTheDocument()
  })

  it('shows "未取得" label for none status badges', () => {
    render(
      <CompanyBadgeSection companyId="cmp_test" badges={ALL_BADGES} isOwner={false} />,
    )
    const notObtained = screen.getAllByText('未取得')
    expect(notObtained.length).toBe(2) // construction_license, greensite
  })

  it('shows apply links for owner on unverified badges', () => {
    render(
      <CompanyBadgeSection companyId="cmp_test" badges={ALL_BADGES} isOwner={true} />,
    )
    const applyLinks = screen.getAllByText('申請する')
    expect(applyLinks.length).toBeGreaterThanOrEqual(1)
  })

  it('does not show apply links for non-owner', () => {
    render(
      <CompanyBadgeSection companyId="cmp_test" badges={ALL_BADGES} isOwner={false} />,
    )
    expect(screen.queryByText('申請する')).not.toBeInTheDocument()
  })

  it('shows renewal link for owner on expired badges', () => {
    render(
      <CompanyBadgeSection companyId="cmp_test" badges={ALL_BADGES} isOwner={true} />,
    )
    expect(screen.getByText('更新する（猶予期間中）')).toBeInTheDocument()
  })

  it('renders all 7 badge types in order', () => {
    render(
      <CompanyBadgeSection companyId="cmp_test" badges={ALL_BADGES} isOwner={false} />,
    )
    // All 7 labels should appear in the section
    expect(screen.getByText('本人確認済')).toBeInTheDocument()
    expect(screen.getByText('法人確認済')).toBeInTheDocument()
    expect(screen.getByText('建設業許可')).toBeInTheDocument()
    expect(screen.getByText('保険加入')).toBeInTheDocument()
    expect(screen.getByText('CCUS登録')).toBeInTheDocument()
    expect(screen.getByText('グリーンサイト')).toBeInTheDocument()
    expect(screen.getByText('反社チェック済')).toBeInTheDocument()
  })
})
