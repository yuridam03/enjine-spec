import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NewCompanyForm } from '@/components/auth/NewCompanyForm'

const mockRefresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText(/企業名/), {
    target: { value: 'テスト建設株式会社' },
  })
  fireEvent.change(screen.getByLabelText(/都道府県/), {
    target: { value: '東京都' },
  })
  fireEvent.change(screen.getByLabelText(/市区町村/), {
    target: { value: '渋谷区' },
  })
  fireEvent.change(screen.getByLabelText(/番地/), {
    target: { value: '1-1-1' },
  })
  fireEvent.change(screen.getByLabelText(/電話番号/), {
    target: { value: '03-1234-5678' },
  })
}

function acceptRequiredConsents() {
  fireEvent.click(
    screen.getByRole('checkbox', {
      name: /求人掲載企業・求職者への紹介のために、求職者情報または求人情報を提供すること/,
    }),
  )
  fireEvent.click(
    screen.getByRole('checkbox', {
      name: /ユーザーの興味のある他社サービスの案内のため、当該サービス提供会社にユーザー情報を提供すること/,
    }),
  )
}

describe('NewCompanyForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders all form fields', () => {
    render(<NewCompanyForm />)
    expect(screen.getByLabelText(/企業名/)).toBeInTheDocument()
    expect(screen.getByLabelText(/郵便番号/)).toBeInTheDocument()
    expect(screen.getByLabelText(/都道府県/)).toBeInTheDocument()
    expect(screen.getByLabelText(/市区町村/)).toBeInTheDocument()
    expect(screen.getByLabelText(/番地/)).toBeInTheDocument()
    expect(screen.getByLabelText(/建物名/)).toBeInTheDocument()
    expect(screen.getByLabelText(/電話番号/)).toBeInTheDocument()
    expect(screen.getByLabelText(/メールアドレス/)).toBeInTheDocument()
    expect(screen.getByLabelText(/担当者名/)).toBeInTheDocument()
    expect(screen.getByLabelText(/連絡先備考/)).toBeInTheDocument()
    expect(screen.getByLabelText(/建設業許可番号/)).toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', {
        name: /求人掲載企業・求職者への紹介のために、求職者情報または求人情報を提供すること/,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', {
        name: /ユーザーの興味のある他社サービスの案内のため、当該サービス提供会社にユーザー情報を提供すること/,
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('登録する')).toBeInTheDocument()
  })

  it('shows provisional registration notice', () => {
    render(<NewCompanyForm />)
    expect(
      screen.getByText(/登録後、運営による審査があります/),
    ).toBeInTheDocument()
  })

  it('validates required fields', async () => {
    render(<NewCompanyForm />)
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      expect(screen.getByText('企業名を入力してください')).toBeInTheDocument()
      expect(screen.getByText('都道府県を入力してください')).toBeInTheDocument()
      expect(screen.getByText('所在地を入力してください')).toBeInTheDocument()
      expect(
        screen.getAllByText('電話番号またはメールアドレスを入力してください')
      ).toHaveLength(2)
    })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('submits form with all required fields', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({ id: '123', name: 'テスト建設', status: 'provisional' }),
    })

    render(<NewCompanyForm />)

    fillRequiredFields()
    acceptRequiredConsents()
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    const [, requestInit] = mockFetch.mock.calls[0]
    expect(requestInit).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })
    expect(JSON.parse(String(requestInit.body))).toMatchObject({
      name: 'テスト建設株式会社',
      address: '東京都渋谷区1-1-1',
      contactInfo: '電話: 03-1234-5678',
      prefecture: '東京都',
      city: '渋谷区',
      streetAddress: '1-1-1',
      contactPhone: '03-1234-5678',
    })
  })

  it('includes optional license number when provided', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ id: '123', name: 'テスト', status: 'provisional' }),
    })

    render(<NewCompanyForm />)

    fireEvent.change(screen.getByLabelText(/企業名/), {
      target: { value: 'テスト建設' },
    })
    fireEvent.change(screen.getByLabelText(/都道府県/), {
      target: { value: '東京都' },
    })
    fireEvent.change(screen.getByLabelText(/番地/), {
      target: { value: '1-1-1' },
    })
    fireEvent.change(screen.getByLabelText(/メールアドレス/), {
      target: { value: 'test@example.com' },
    })
    fireEvent.change(screen.getByLabelText(/建設業許可番号/), {
      target: { value: '第12345号' },
    })
    acceptRequiredConsents()
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    const [, requestInit] = mockFetch.mock.calls[0]
    expect(JSON.parse(String(requestInit.body))).toMatchObject({
      name: 'テスト建設',
      address: '東京都1-1-1',
      contactInfo: 'メール: test@example.com',
      prefecture: '東京都',
      streetAddress: '1-1-1',
      contactEmail: 'test@example.com',
      constructionLicenseNumber: '第12345号',
    })
  })

  it('calls router.refresh() on success', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ id: '123', name: 'テスト', status: 'provisional' }),
    })

    render(<NewCompanyForm />)

    fillRequiredFields()
    acceptRequiredConsents()
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      expect(mockRefresh).toHaveBeenCalled()
    })
  })

  it('shows server validation errors (400)', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: () =>
        Promise.resolve({
          error: 'Validation failed',
          details: { name: '企業名が重複しています' },
        }),
    })

    render(<NewCompanyForm />)

    fillRequiredFields()
    acceptRequiredConsents()
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      expect(screen.getByText('企業名が重複しています')).toBeInTheDocument()
    })
  })

  it('redirects to login on 401', async () => {
    const mockLocation = { href: '' }
    Object.defineProperty(window, 'location', {
      value: mockLocation,
      writable: true,
      configurable: true,
    })

    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ error: 'Unauthorized' }),
    })

    render(<NewCompanyForm />)

    fillRequiredFields()
    acceptRequiredConsents()
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      expect(window.location.href).toBe('/auth/login')
    })
  })

  it('blocks submit until both consent items are checked', async () => {
    render(<NewCompanyForm />)

    fillRequiredFields()
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      expect(screen.getByText('同意事項を確認してください')).toBeInTheDocument()
      expect(
        screen.getAllByText('この同意は必須です'),
      ).toHaveLength(2)
    })
    expect(mockFetch).not.toHaveBeenCalled()
  })
})
