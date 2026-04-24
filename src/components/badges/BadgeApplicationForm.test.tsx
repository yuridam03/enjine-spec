import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { BadgeApplicationForm } from './BadgeApplicationForm'
import type { BadgeFormConfig } from './BadgeApplicationForm'

// Mock fetch
const mockFetch = vi.fn()
global.fetch = mockFetch

const testConfig: BadgeFormConfig = {
  badgeType: 'corporate',
  title: '法人確認バッジの申請',
  description: '法人登記簿謄本等の書類をアップロードしてください。',
  fields: [
    { name: 'corp_number', label: '法人番号', type: 'text', required: true, placeholder: '1234567890123' },
    { name: 'notes', label: '備考', type: 'textarea' },
    {
      name: 'company_type',
      label: '法人種別',
      type: 'select',
      options: [
        { value: 'kabushiki', label: '株式会社' },
        { value: 'goudou', label: '合同会社' },
      ],
    },
  ],
  documentUpload: {
    enabled: true,
    maxFiles: 3,
    acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    instructions: 'JPEG, PNG, PDF（各8MB以下）',
  },
}

const testConfigNoUpload: BadgeFormConfig = {
  ...testConfig,
  documentUpload: { ...testConfig.documentUpload, enabled: false },
}

describe('BadgeApplicationForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders title and description', () => {
    render(<BadgeApplicationForm config={testConfig} />)
    expect(screen.getByText('法人確認バッジの申請')).toBeTruthy()
    expect(screen.getByText('法人登記簿謄本等の書類をアップロードしてください。')).toBeTruthy()
  })

  it('renders all form fields', () => {
    render(<BadgeApplicationForm config={testConfig} />)
    expect(screen.getByLabelText(/法人番号/)).toBeTruthy()
    expect(screen.getByLabelText(/備考/)).toBeTruthy()
    expect(screen.getByLabelText(/法人種別/)).toBeTruthy()
  })

  it('renders text input with placeholder', () => {
    render(<BadgeApplicationForm config={testConfig} />)
    const input = screen.getByLabelText(/法人番号/) as HTMLInputElement
    expect(input.placeholder).toBe('1234567890123')
  })

  it('renders select with options', () => {
    render(<BadgeApplicationForm config={testConfig} />)
    const select = screen.getByLabelText(/法人種別/) as HTMLSelectElement
    expect(select.options).toHaveLength(3) // empty + 2 options
    expect(select.options[1].text).toBe('株式会社')
    expect(select.options[2].text).toBe('合同会社')
  })

  it('renders document upload section when enabled', () => {
    render(<BadgeApplicationForm config={testConfig} />)
    expect(screen.getByText(/ファイルをドラッグ&ドロップ/)).toBeTruthy()
  })

  it('does not render document upload when disabled', () => {
    const config: BadgeFormConfig = {
      ...testConfig,
      documentUpload: { ...testConfig.documentUpload, enabled: false },
    }
    render(<BadgeApplicationForm config={config} />)
    expect(screen.queryByText(/ファイルをドラッグ&ドロップ/)).toBeNull()
  })

  it('renders submit button', () => {
    render(<BadgeApplicationForm config={testConfig} />)
    expect(screen.getByRole('button', { name: /申請する/ })).toBeTruthy()
  })

  it('shows validation error for empty required fields on submit', async () => {
    render(<BadgeApplicationForm config={testConfig} />)
    const submitButton = screen.getByRole('button', { name: /申請する/ })
    fireEvent.click(submitButton)
    await waitFor(() => {
      expect(screen.getByText(/法人番号.*必須/)).toBeTruthy()
    })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('submits form data via fetch on valid submission', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ application: { id: 'bapp_test' } }),
    })

    render(<BadgeApplicationForm config={testConfigNoUpload} />)

    // Fill required field
    const corpInput = screen.getByLabelText(/法人番号/) as HTMLInputElement
    fireEvent.change(corpInput, { target: { value: '1234567890123' } })

    // Submit
    const submitButton = screen.getByRole('button', { name: /申請する/ })
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    const [url, options] = mockFetch.mock.calls[0]
    expect(url).toBe('/api/badge-applications')
    expect(options.method).toBe('POST')
    expect(options.body).toBeInstanceOf(FormData)
  })

  it('shows success message after successful submission', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ application: { id: 'bapp_test' } }),
    })

    render(<BadgeApplicationForm config={testConfigNoUpload} />)
    const corpInput = screen.getByLabelText(/法人番号/) as HTMLInputElement
    fireEvent.change(corpInput, { target: { value: '1234567890123' } })
    fireEvent.click(screen.getByRole('button', { name: /申請する/ }))

    await waitFor(() => {
      expect(screen.getByText(/申請が完了しました/)).toBeTruthy()
    })
  })

  it('shows error message on API failure', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Active application already exists' }),
    })

    render(<BadgeApplicationForm config={testConfigNoUpload} />)
    const corpInput = screen.getByLabelText(/法人番号/) as HTMLInputElement
    fireEvent.change(corpInput, { target: { value: '1234567890123' } })
    fireEvent.click(screen.getByRole('button', { name: /申請する/ }))

    await waitFor(() => {
      expect(screen.getByText(/Active application already exists/)).toBeTruthy()
    })
  })

  it('calls onSubmitSuccess callback after successful submission', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ application: { id: 'bapp_test' } }),
    })
    const onSubmitSuccess = vi.fn()

    render(<BadgeApplicationForm config={testConfigNoUpload} onSubmitSuccess={onSubmitSuccess} />)
    const corpInput = screen.getByLabelText(/法人番号/) as HTMLInputElement
    fireEvent.change(corpInput, { target: { value: '1234567890123' } })
    fireEvent.click(screen.getByRole('button', { name: /申請する/ }))

    await waitFor(() => {
      expect(onSubmitSuccess).toHaveBeenCalledTimes(1)
    })
  })

  it('disables submit button while submitting', async () => {
    let resolvePromise: (value: unknown) => void
    mockFetch.mockReturnValueOnce(
      new Promise((resolve) => { resolvePromise = resolve })
    )

    render(<BadgeApplicationForm config={testConfigNoUpload} />)
    const corpInput = screen.getByLabelText(/法人番号/) as HTMLInputElement
    fireEvent.change(corpInput, { target: { value: '1234567890123' } })
    fireEvent.click(screen.getByRole('button', { name: /申請する/ }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /送信中/ })).toBeTruthy()
      expect((screen.getByRole('button', { name: /送信中/ }) as HTMLButtonElement).disabled).toBe(true)
    })

    resolvePromise!({
      ok: true,
      json: () => Promise.resolve({ application: { id: 'bapp_test' } }),
    })
  })

  it('shows validation error when no documents uploaded with upload enabled', async () => {
    render(<BadgeApplicationForm config={testConfig} />)
    const corpInput = screen.getByLabelText(/法人番号/) as HTMLInputElement
    fireEvent.change(corpInput, { target: { value: '1234567890123' } })
    fireEvent.click(screen.getByRole('button', { name: /申請する/ }))
    await waitFor(() => {
      expect(screen.getByText(/書類を1つ以上アップロード/)).toBeTruthy()
    })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('does not require documents when upload is disabled', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ application: { id: 'bapp_test' } }),
    })
    render(<BadgeApplicationForm config={testConfigNoUpload} />)
    const corpInput = screen.getByLabelText(/法人番号/) as HTMLInputElement
    fireEvent.change(corpInput, { target: { value: '1234567890123' } })
    fireEvent.click(screen.getByRole('button', { name: /申請する/ }))
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })
  })
})
