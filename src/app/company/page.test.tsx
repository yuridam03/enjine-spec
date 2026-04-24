/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CompanyRow } from '@/lib/companies/helpers'
import type {
  CompanyProfileRevisionSummary,
  CompanyProfileSnapshot,
} from '@/lib/companies/profile-revisions'

const mockRedirect = vi.fn()
const mockGetCurrentUser = vi.fn()
const mockGetLatestUserRecord = vi.fn()
const mockFrom = vi.fn()
const mockGetCompanyEditableProfileState = vi.fn()
const mockCompanyProfile = vi.fn()

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    mockRedirect(url)
    throw new Error('NEXT_REDIRECT')
  },
}))

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
  getLatestUserRecord: () => mockGetLatestUserRecord(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

vi.mock('@/lib/companies/profile-revision-service', () => ({
  getCompanyEditableProfileState: (...args: unknown[]) =>
    mockGetCompanyEditableProfileState(...args),
}))

vi.mock('@/components/company/CompanyProfile', () => ({
  CompanyProfile: (props: Record<string, unknown>) => {
    mockCompanyProfile(props)
    return <div data-testid="company-profile" />
  },
}))

const baseCompanyRow: CompanyRow = {
  id: 'cmp_profile',
  name: '承認済み会社',
  address: '東京都渋谷区1-2-3',
  contact_info: '03-1234-5678',
  postal_code: '1500001',
  prefecture: '東京都',
  city: '渋谷区',
  street_address: '1-2-3',
  building: null,
  contact_phone: '03-1234-5678',
  contact_email: 'info@example.com',
  contact_person: '担当者',
  contact_notes: null,
  construction_license_number: '東京都知事許可第12345号',
  website_url: null,
  instagram_url: null,
  x_url: null,
  facebook_url: null,
  capital_amount: 12_000_000,
  founded_year: 2020,
  employee_count: 10,
  service_area_prefectures: [],
  business_category_large_codes: [],
  business_category_small_codes: [],
  strengths: '強み',
  specialties: '得意分野',
  logo_url: null,
  photo_urls: [],
  profile_base_hash: 'approved-hash',
  status: 'active',
  receiving_interest: 'soon',
  receiving_interest_set_at: '2026-04-01T00:00:00Z',
  identity_verification_status: 'verified',
  stripe_identity_session_id: null,
  anti_social_check_status: 'verified',
  anti_social_check_expires_at: null,
  invoice_registration_number: null,
  last_invoice_seq: 0,
  referral_code: 'ABCD1234',
  referral_count: 0,
  referral_badge: null,
  average_rating: 4.2,
  rejection_reason: null,
  merged_into_company_id: null,
  merged_at: null,
  merged_by_user_id: null,
  merge_note: null,
  created_at: '2026-04-01T00:00:00Z',
  updated_at: '2026-04-01T00:00:00Z',
}

const editableSnapshot: CompanyProfileSnapshot = {
  name: '審査中会社名',
  address: '東京都渋谷区1-2-3',
  postalCode: '1500001',
  prefecture: '東京都',
  city: '渋谷区',
  streetAddress: '1-2-3',
  building: null,
  contactInfo: '03-1234-5678',
  contactPhone: '03-1234-5678',
  contactEmail: 'info@example.com',
  contactPerson: '担当者',
  contactNotes: null,
  constructionLicenseNumber: '東京都知事許可第12345号',
  invoiceRegistrationNumber: null,
  websiteUrl: null,
  instagramUrl: null,
  xUrl: null,
  facebookUrl: null,
  capitalAmount: 12_000_000,
  foundedYear: 2020,
  employeeCount: 10,
  serviceAreaPrefectures: [],
  businessCategoryLargeCodes: [],
  businessCategorySmallCodes: [],
  specialties: '得意分野',
  strengths: '強み',
}

const activeRevisionSummary: CompanyProfileRevisionSummary = {
  id: 'cpr_profile',
  status: 'pending_review',
  changedFields: ['name'],
  diff: [
    {
      field: 'name',
      label: '企業名',
      oldValue: '承認済み会社',
      newValue: '審査中会社名',
    },
  ],
  requestedByUserId: 'usr_admin',
  submittedAt: '2026-04-10T09:00:00Z',
  reviewedAt: null,
  rejectionReason: null,
  editableSnapshotVersion: 'revision:cpr_profile:1',
  revisionVersion: 1,
}

describe('CompanyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockGetCurrentUser.mockResolvedValue({
      user_id: 'usr_admin',
      company_id: 'cmp_profile',
      phone_verified: true,
    })
    mockGetLatestUserRecord.mockResolvedValue({
      id: 'usr_admin',
      company_id: 'cmp_profile',
      role: 'admin',
      phone_verified: true,
    })
    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: baseCompanyRow, error: null }),
        }),
      }),
    }))
    mockGetCompanyEditableProfileState.mockResolvedValue({
      approvedSnapshot: editableSnapshot,
      editableSnapshot,
      editableSnapshotVersion: 'revision:cpr_profile:1',
      activeRevisionSummary,
      pendingRevision: { id: 'cpr_profile' },
      latestRejectedRevision: null,
    })
  })

  it('overlays editable snapshot and passes save notice to CompanyProfile', async () => {
    const { default: CompanyPage } = await import('./page')
    const component = await CompanyPage({
      searchParams: Promise.resolve({ notice: 'profile_saved' }),
    })

    render(component)

    expect(screen.getByTestId('company-profile')).toBeInTheDocument()
    expect(mockCompanyProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        company: expect.objectContaining({ name: '審査中会社名' }),
        notice: 'profile_saved',
        profileRevisionSummary: activeRevisionSummary,
        userRole: 'admin',
      }),
    )
  })
})
