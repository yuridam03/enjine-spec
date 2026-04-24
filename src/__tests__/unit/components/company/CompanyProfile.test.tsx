import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CompanyProfile } from '@/components/company/CompanyProfile'
import type { CompanyResponse } from '@/lib/companies/helpers'
import type { CompanyProfileRevisionSummary } from '@/lib/companies/profile-revisions'

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/components/company/StatusBadge', () => ({
  StatusBadge: () => <div data-testid="status-badge" />,
}))

vi.mock('@/components/company/ReceivingInterestSelector', () => ({
  ReceivingInterestSelector: () => <div data-testid="receiving-interest-selector" />,
}))

vi.mock('@/components/company/IdentityVerificationSection', () => ({
  IdentityVerificationSection: () => <div data-testid="identity-verification-section" />,
}))

vi.mock('@/components/company/AntiSocialCheckSection', () => ({
  AntiSocialCheckSection: () => <div data-testid="anti-social-check-section" />,
}))

vi.mock('@/components/company/ReferralSection', () => ({
  ReferralSection: () => <div data-testid="referral-section" />,
}))

vi.mock('@/components/ui/FallbackImage', () => ({
  FallbackImage: ({ alt }: { alt: string }) => <img alt={alt} />,
}))

const baseCompany: CompanyResponse = {
  id: 'cmp_test',
  name: 'テスト建設',
  address: '東京都渋谷区神南1-2-3 テストビル5F',
  contactInfo: '電話: 03-1234-5678 / メール: info@example.com / 担当: 山田太郎',
  postalCode: '150-0041',
  prefecture: '東京都',
  city: '渋谷区',
  streetAddress: '神南1-2-3',
  building: 'テストビル5F',
  contactPhone: '03-1234-5678',
  contactEmail: 'info@example.com',
  contactPerson: '山田太郎',
  contactNotes: '平日9-18時',
  constructionLicenseNumber: '東京都知事許可第12345号',
  websiteUrl: null,
  instagramUrl: null,
  xUrl: null,
  facebookUrl: null,
  capitalAmount: 12_340_000,
  foundedYear: null,
  employeeCount: null,
  serviceAreaPrefectures: [],
  businessCategoryLargeCodes: [],
  businessCategorySmallCodes: [],
  strengths: '対応が早い',
  specialties: '内装工事',
  status: 'active',
  receivingInterest: 'soon',
  receivingInterestSetAt: '2026-03-31T00:00:00Z',
  identityVerificationStatus: 'verified',
  antiSocialCheckStatus: 'verified',
  antiSocialCheckExpiresAt: null,
  invoiceRegistrationNumber: null,
  lastInvoiceSeq: 0,
  referralCode: 'ABCD1234',
  referralCount: 0,
  referralBadge: null,
  averageRating: 4.2,
  logoUrl: null,
  photoUrls: [],
  rejectionReason: null,
  createdAt: '2026-03-31T00:00:00Z',
  updatedAt: '2026-03-31T00:00:00Z',
}

const pendingRevisionSummary: CompanyProfileRevisionSummary = {
  id: 'cpr_pending',
  status: 'pending_review',
  changedFields: ['name'],
  diff: [
    {
      field: 'name',
      label: '企業名',
      oldValue: '旧企業名',
      newValue: 'テスト建設',
    },
  ],
  requestedByUserId: 'usr_admin',
  submittedAt: '2026-04-10T00:00:00Z',
  reviewedAt: null,
  rejectionReason: null,
  editableSnapshotVersion: 'revision:cpr_pending:1',
  revisionVersion: 1,
}

const rejectedRevisionSummary: CompanyProfileRevisionSummary = {
  ...pendingRevisionSummary,
  id: 'cpr_rejected',
  status: 'rejected',
  rejectionReason: '住所の確認資料を追加してください',
}

describe('CompanyProfile', () => {
  it('renders structured address and contact fields separately when present', () => {
    render(<CompanyProfile company={baseCompany} userRole="member" />)

    expect(screen.getByText('郵便番号')).toBeInTheDocument()
    expect(screen.getByText('150-0041')).toBeInTheDocument()
    expect(screen.getByText('都道府県')).toBeInTheDocument()
    expect(screen.getByText('東京都')).toBeInTheDocument()
    expect(screen.getByText('市区町村')).toBeInTheDocument()
    expect(screen.getByText('渋谷区')).toBeInTheDocument()
    expect(screen.getByText('番地')).toBeInTheDocument()
    expect(screen.getByText('神南1-2-3')).toBeInTheDocument()
    expect(screen.getByText('建物名')).toBeInTheDocument()
    expect(screen.getByText('テストビル5F')).toBeInTheDocument()
    expect(screen.getByText('電話番号')).toBeInTheDocument()
    expect(screen.getByText('03-1234-5678')).toBeInTheDocument()
    expect(screen.getByText('メールアドレス')).toBeInTheDocument()
    expect(screen.getByText('info@example.com')).toBeInTheDocument()
    expect(screen.getByText('担当者')).toBeInTheDocument()
    expect(screen.getByText('山田太郎')).toBeInTheDocument()
    expect(screen.getByText('備考')).toBeInTheDocument()
    expect(screen.getByText('平日9-18時')).toBeInTheDocument()
    expect(screen.getByText('資本金')).toBeInTheDocument()
    expect(screen.getByText('1234万円')).toBeInTheDocument()
    expect(screen.queryByText(/^所在地$/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^連絡先$/)).not.toBeInTheDocument()
  })

  it('falls back to legacy aggregated fields when structured values are absent', () => {
    render(
      <CompanyProfile
        company={{
          ...baseCompany,
          postalCode: null,
          prefecture: null,
          city: null,
          streetAddress: null,
          building: null,
          contactPhone: null,
          contactEmail: null,
          contactPerson: null,
          contactNotes: null,
        }}
        userRole="member"
      />
    )

    expect(screen.getByText('所在地')).toBeInTheDocument()
    expect(screen.getByText('東京都渋谷区神南1-2-3 テストビル5F')).toBeInTheDocument()
    expect(screen.getByText('連絡先')).toBeInTheDocument()
    expect(
      screen.getByText('電話: 03-1234-5678 / メール: info@example.com / 担当: 山田太郎')
    ).toBeInTheDocument()
    expect(screen.queryByText('郵便番号')).not.toBeInTheDocument()
    expect(screen.queryByText('電話番号')).not.toBeInTheDocument()
  })

  it('renders save notice and pending review banner', () => {
    render(
      <CompanyProfile
        company={baseCompany}
        userRole="member"
        notice="profile_saved"
        profileRevisionSummary={pendingRevisionSummary}
      />
    )

    expect(screen.getByText('企業情報を保存しました。')).toBeInTheDocument()
    expect(
      screen.getByText('変更内容は現在審査中です。承認後に公開情報へ反映されます。'),
    ).toBeInTheDocument()
  })

  it('renders rejected revision banner and reason', () => {
    render(
      <CompanyProfile
        company={baseCompany}
        userRole="member"
        profileRevisionSummary={rejectedRevisionSummary}
      />
    )

    expect(
      screen.getByText('差し戻しされた企業情報の変更内容を表示しています。'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('差し戻し理由: 住所の確認資料を追加してください'),
    ).toBeInTheDocument()
  })
})
