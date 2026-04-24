import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { CompanyEditForm } from '@/components/company/CompanyEditForm'
import type { CompanyResponse } from '@/lib/companies/helpers'
import type { CompanyProfileRevisionSummary } from '@/lib/companies/profile-revisions'

// Mock next/navigation
const mockReplace = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
}))

const mockCompany: CompanyResponse = {
  id: 'cmp_SEED000000000000000001',
  name: 'テスト建設株式会社',
  address: '東京都渋谷区1-2-3',
  contactInfo: '03-1234-5678',
  postalCode: null,
  prefecture: '東京都',
  city: '渋谷区',
  streetAddress: '1-2-3',
  building: null,
  contactPhone: '03-1234-5678',
  contactEmail: null,
  contactPerson: null,
  contactNotes: null,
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
  strengths: '木造建築に強み',
  specialties: 'リフォーム',
  status: 'provisional',
  receivingInterest: 'if_timing',
  receivingInterestSetAt: '2026-03-13T00:00:00Z',
  identityVerificationStatus: 'none',
  antiSocialCheckStatus: 'none',
  antiSocialCheckExpiresAt: null,
  invoiceRegistrationNumber: null,
  lastInvoiceSeq: 0,
  referralCode: 'ABCD2345',
  referralCount: 0,
  referralBadge: null,
  averageRating: 0,
  logoUrl: null,
  photoUrls: [],
  rejectionReason: null,
  createdAt: '2026-03-13T00:00:00Z',
  updatedAt: '2026-03-13T00:00:00Z',
}

const editableSnapshotVersion = 'company:test-base-hash'

const rejectedRevisionSummary: CompanyProfileRevisionSummary = {
  id: 'cpr_test',
  status: 'rejected',
  changedFields: ['name'],
  diff: [
    {
      field: 'name',
      label: '企業名',
      oldValue: '旧企業名',
      newValue: '新企業名',
    },
  ],
  requestedByUserId: 'usr_test',
  submittedAt: '2026-04-07T10:00:00Z',
  reviewedAt: '2026-04-07T11:00:00Z',
  rejectionReason: '商号を確認できる資料を追記してください',
  editableSnapshotVersion: 'revision:cpr_test:2',
  revisionVersion: 2,
}

function renderForm(
  company: CompanyResponse = mockCompany,
  options: {
    profileRevisionSummary?: CompanyProfileRevisionSummary | null
    editableVersion?: string
  } = {},
) {
  return render(
    <CompanyEditForm
      company={company}
      companyId={company.id}
      editableSnapshotVersion={options.editableVersion ?? editableSnapshotVersion}
      profileRevisionSummary={options.profileRevisionSummary}
    />,
  )
}

describe('CompanyEditForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
  })

  it('renders with initial values from company data', () => {
    const company = {
      ...mockCompany,
      invoiceRegistrationNumber: 'T1234567890123',
    }
    renderForm(company)

    expect(screen.getByDisplayValue('テスト建設株式会社')).toBeInTheDocument()
    expect(screen.getByDisplayValue('東京都')).toBeInTheDocument()
    expect(screen.getByDisplayValue('渋谷区')).toBeInTheDocument()
    expect(screen.getByDisplayValue('1-2-3')).toBeInTheDocument()
    expect(screen.getByDisplayValue('03-1234-5678')).toBeInTheDocument()
    expect(
      screen.getByDisplayValue('東京都知事許可第12345号')
    ).toBeInTheDocument()
    expect(screen.getByDisplayValue('T1234567890123')).toBeInTheDocument()
    expect(
      screen.getByText('国税庁から交付された登録番号（T+13桁の数字）を入力してください')
    ).toBeInTheDocument()
    expect(screen.getByDisplayValue('1234')).toBeInTheDocument()
    expect(screen.getByDisplayValue('リフォーム')).toBeInTheDocument()
    expect(screen.getByDisplayValue('木造建築に強み')).toBeInTheDocument()
  })

  it('shows validation error when invoice registration number format is invalid', async () => {
    renderForm()

    fireEvent.change(
      screen.getByLabelText('適格請求書発行事業者登録番号'),
      { target: { value: '1234567890123' } }
    )

    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    expect(
      await screen.findByText('適格請求書発行事業者登録番号は T + 13桁で入力してください')
    ).toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('shows validation error when required fields are empty', async () => {
    renderForm()

    const nameInput = screen.getByDisplayValue('テスト建設株式会社')
    fireEvent.change(nameInput, { target: { value: '' } })

    const submitButton = screen.getByRole('button', { name: '保存' })
    fireEvent.click(submitButton)

    expect(await screen.findByText('企業名は必須です')).toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('shows validation error when name exceeds max length', async () => {
    renderForm()

    const nameInput = screen.getByDisplayValue('テスト建設株式会社')
    fireEvent.change(nameInput, {
      target: { value: 'あ'.repeat(201) },
    })

    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    expect(
      await screen.findByText('企業名は200文字以下で入力してください')
    ).toBeInTheDocument()
  })

  it('submits form successfully and redirects to company page with notice', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ company: mockCompany }),
    })

    renderForm()

    fireEvent.change(screen.getByLabelText('適格請求書発行事業者登録番号'), {
      target: { value: 'T1234567890123' },
    })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `/api/companies/${mockCompany.id}`,
        expect.objectContaining({ method: 'PATCH' })
      )
    })

    const [, requestInit] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(JSON.parse(String(requestInit?.body))).toMatchObject({
      address: '東京都渋谷区1-2-3',
      capitalAmount: 12340000,
      editableSnapshotVersion,
      invoiceRegistrationNumber: 'T1234567890123',
    })
    expect(mockReplace).toHaveBeenCalledWith('/company?notice=profile_saved')
  })

  it('submits the latest strengths value even when submit happens before rerender', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ company: mockCompany }),
    })

    renderForm()

    const strengthsField = screen.getByLabelText('強み・こだわり')
    const form = screen.getByRole('button', { name: '保存' }).closest('form')

    expect(form).not.toBeNull()

    await act(async () => {
      fireEvent.input(strengthsField, {
        target: { value: 'E2E で更新した企業紹介' },
      })
      fireEvent.submit(form!)
    })

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `/api/companies/${mockCompany.id}`,
        expect.objectContaining({ method: 'PATCH' })
      )
    })

    const [, requestInit] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(JSON.parse(String(requestInit?.body))).toMatchObject({
      editableSnapshotVersion,
      strengths: 'E2E で更新した企業紹介',
    })
  })

  it('shows server error on API failure', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: 'name is required' }),
    })

    renderForm()

    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    expect(
      await screen.findByText('name is required')
    ).toBeInTheDocument()
  })

  it('shows validation error when capital amount has more than two decimals', async () => {
    renderForm()

    fireEvent.change(screen.getByLabelText('資本金'), {
      target: { value: '100.123' },
    })

    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    expect(
      await screen.findByText('資本金は0以上・小数2桁以内の数値で入力してください')
    ).toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('disables submit button while submitting', async () => {
    let resolvePromise: () => void
    ;(global.fetch as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise((resolve) => {
        resolvePromise = () =>
          resolve({ ok: true, json: async () => ({ company: mockCompany }) })
      })
    )

    renderForm()

    const submitButton = screen.getByRole('button', { name: '保存' })
    fireEvent.click(submitButton)

    expect(screen.getByRole('button', { name: '保存中...' })).toBeDisabled()

    resolvePromise!()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '保存' })).not.toBeDisabled()
    })
  })

  it('shows rejected revision banner and reason', () => {
    renderForm(mockCompany, {
      editableVersion: rejectedRevisionSummary.editableSnapshotVersion,
      profileRevisionSummary: rejectedRevisionSummary,
    })

    expect(
      screen.getByText('前回の変更申請は差し戻されています'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('差し戻し理由: 商号を確認できる資料を追記してください'),
    ).toBeInTheDocument()
  })
})
