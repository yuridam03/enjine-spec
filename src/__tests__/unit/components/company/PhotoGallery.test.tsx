import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { PhotoGallery } from '@/components/company/PhotoGallery'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  default: ({ fill, sizes, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  ),
}))

const TEST_COMPANY_ID = 'cmp_SEED000000000000000001'
const TEST_PHOTO_ID = 'pht_SEED000000000000000001'
const testPhotoUrl = `https://abc.supabase.co/storage/v1/object/public/companies/${TEST_COMPANY_ID}/photos/${TEST_PHOTO_ID}.jpg`

describe('PhotoGallery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
    global.confirm = vi.fn(() => true)
  })

  it('renders empty state when no photos', () => {
    render(
      <PhotoGallery companyId={TEST_COMPANY_ID} initialPhotos={[]} />
    )

    expect(
      screen.getByText('施工実績はまだ登録されていません')
    ).toBeInTheDocument()
    expect(screen.getByText('施工実績を追加')).toBeInTheDocument()
  })

  it('renders photo grid', () => {
    render(
      <PhotoGallery
        companyId={TEST_COMPANY_ID}
        initialPhotos={[testPhotoUrl]}
      />
    )

    expect(screen.getByAltText('施工実績画像 1')).toBeInTheDocument()
    expect(
      screen.queryByText('施工実績はまだ登録されていません')
    ).not.toBeInTheDocument()
  })

  it('disables add button when at 10 photo limit', () => {
    const photos = Array.from(
      { length: 10 },
      (_, i) =>
        `https://abc.supabase.co/storage/v1/object/public/companies/comp/photos/photo-${i}.jpg`
    )

    render(
      <PhotoGallery companyId={TEST_COMPANY_ID} initialPhotos={photos} />
    )

    expect(screen.getByText('施工実績を追加')).toBeDisabled()
    expect(screen.getByText('最大10枚です')).toBeInTheDocument()
  })

  it('uploads photo successfully', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        photoUrl: testPhotoUrl,
        photoUrls: [testPhotoUrl],
      }),
    })

    render(
      <PhotoGallery companyId={TEST_COMPANY_ID} initialPhotos={[]} />
    )

    const input = screen.getByLabelText('施工実績画像ファイルを選択')
    const file = new File([new ArrayBuffer(1024)], 'photo.jpg', {
      type: 'image/jpeg',
    })

    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `/api/companies/${TEST_COMPANY_ID}/photos`,
        expect.objectContaining({ method: 'POST' })
      )
    })
  })

  it('deletes photo successfully', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ photoUrls: [] }),
    })

    render(
      <PhotoGallery
        companyId={TEST_COMPANY_ID}
        initialPhotos={[testPhotoUrl]}
      />
    )

    const deleteButton = screen.getByLabelText('施工実績画像を削除')
    expect(deleteButton.className).toContain('opacity-100')
    expect(deleteButton.className).toContain('sm:opacity-0')
    fireEvent.click(deleteButton)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `/api/companies/${TEST_COMPANY_ID}/photos/${TEST_PHOTO_ID}`,
        expect.objectContaining({ method: 'DELETE' })
      )
    })
  })

  it('shows error for file too large', async () => {
    render(
      <PhotoGallery companyId={TEST_COMPANY_ID} initialPhotos={[]} />
    )

    const input = screen.getByLabelText('施工実績画像ファイルを選択')
    const bigFile = new File([new ArrayBuffer(9_000_000)], 'big.jpg', {
      type: 'image/jpeg',
    })

    fireEvent.change(input, { target: { files: [bigFile] } })

    expect(
      await screen.findByText('ファイルサイズは8MB以下にしてください')
    ).toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
