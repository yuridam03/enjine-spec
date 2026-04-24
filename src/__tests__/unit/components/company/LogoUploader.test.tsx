import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { LogoUploader } from '@/components/company/LogoUploader'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  default: ({ fill, sizes, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  ),
}))

const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const TEST_LOGO_URL = 'https://abc.supabase.co/storage/v1/object/public/companies/logo.jpg'

describe('LogoUploader', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
    global.URL.createObjectURL = vi.fn(() => 'blob:preview-url')
    global.URL.revokeObjectURL = vi.fn()
    global.confirm = vi.fn(() => true)
  })

  it('renders placeholder when no logo', () => {
    render(
      <LogoUploader
        companyId={TEST_COMPANY_ID}
        currentLogoUrl={null}
        companyName="テスト建設"
      />
    )

    expect(screen.getByText('テ')).toBeInTheDocument()
    expect(screen.getByText('ロゴを変更')).toBeInTheDocument()
  })

  it('renders current logo image', () => {
    render(
      <LogoUploader
        companyId={TEST_COMPANY_ID}
        currentLogoUrl={TEST_LOGO_URL}
        companyName="テスト建設"
      />
    )

    expect(screen.getByAltText('企業ロゴ')).toBeInTheDocument()
    expect(screen.getByText('ロゴを削除')).toBeInTheDocument()
  })

  it('shows error for file too large', async () => {
    render(
      <LogoUploader
        companyId={TEST_COMPANY_ID}
        currentLogoUrl={null}
        companyName="テスト建設"
      />
    )

    const input = screen.getByLabelText('ロゴファイルを選択')
    const bigFile = new File([new ArrayBuffer(9_000_000)], 'big.jpg', {
      type: 'image/jpeg',
    })

    fireEvent.change(input, { target: { files: [bigFile] } })

    expect(
      await screen.findByText('ファイルサイズは8MB以下にしてください')
    ).toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('shows error for invalid MIME type', async () => {
    render(
      <LogoUploader
        companyId={TEST_COMPANY_ID}
        currentLogoUrl={null}
        companyName="テスト建設"
      />
    )

    const input = screen.getByLabelText('ロゴファイルを選択')
    const gifFile = new File([new ArrayBuffer(1024)], 'logo.gif', {
      type: 'image/gif',
    })

    fireEvent.change(input, { target: { files: [gifFile] } })

    expect(
      await screen.findByText('JPEGまたはPNGのみアップロードできます')
    ).toBeInTheDocument()
  })

  it('uploads logo successfully', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ logoUrl: TEST_LOGO_URL }),
    })

    render(
      <LogoUploader
        companyId={TEST_COMPANY_ID}
        currentLogoUrl={null}
        companyName="テスト建設"
      />
    )

    const input = screen.getByLabelText('ロゴファイルを選択')
    const file = new File([new ArrayBuffer(1024)], 'logo.jpg', {
      type: 'image/jpeg',
    })

    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `/api/companies/${TEST_COMPANY_ID}/logo`,
        expect.objectContaining({ method: 'POST' })
      )
    })
  })

  it('deletes logo successfully', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ logoUrl: null }),
    })

    render(
      <LogoUploader
        companyId={TEST_COMPANY_ID}
        currentLogoUrl={TEST_LOGO_URL}
        companyName="テスト建設"
      />
    )

    fireEvent.click(screen.getByText('ロゴを削除'))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `/api/companies/${TEST_COMPANY_ID}/logo`,
        expect.objectContaining({ method: 'DELETE' })
      )
    })
  })
})
