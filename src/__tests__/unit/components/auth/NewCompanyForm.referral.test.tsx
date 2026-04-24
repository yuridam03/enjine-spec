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

describe('NewCompanyForm referralCode', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('includes referralCode in API request when provided', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ id: '123', name: 'テスト', status: 'provisional' }),
    })

    render(<NewCompanyForm referralCode="ABC123" />)
    fillRequiredFields()
    acceptRequiredConsents()
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    const [, requestInit] = mockFetch.mock.calls[0]
    expect(JSON.parse(String(requestInit.body))).toMatchObject({
      name: 'テスト建設株式会社',
      address: '東京都渋谷区1-1-1',
      contactInfo: '電話: 03-1234-5678',
      prefecture: '東京都',
      city: '渋谷区',
      streetAddress: '1-1-1',
      contactPhone: '03-1234-5678',
      referralCode: 'ABC123',
    })
  })

  it('omits referralCode from API request when not provided', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ id: '123', name: 'テスト', status: 'provisional' }),
    })

    render(<NewCompanyForm />)
    fillRequiredFields()
    acceptRequiredConsents()
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    const [, requestInit] = mockFetch.mock.calls[0]
    expect(JSON.parse(String(requestInit.body))).toMatchObject({
      name: 'テスト建設株式会社',
      address: '東京都渋谷区1-1-1',
      contactInfo: '電話: 03-1234-5678',
      prefecture: '東京都',
      city: '渋谷区',
      streetAddress: '1-1-1',
      contactPhone: '03-1234-5678',
    })
    expect(JSON.parse(String(requestInit.body)).referralCode).toBeUndefined()
  })

  it('omits referralCode from API request when empty string', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ id: '123', name: 'テスト', status: 'provisional' }),
    })

    render(<NewCompanyForm referralCode="" />)
    fillRequiredFields()
    acceptRequiredConsents()
    fireEvent.click(screen.getByText('登録する'))

    await waitFor(() => {
      const body = JSON.parse(
        (mockFetch.mock.calls[0][1] as { body: string }).body,
      )
      expect(body.referralCode).toBeUndefined()
    })
  })
})
