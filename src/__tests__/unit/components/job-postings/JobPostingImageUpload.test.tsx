import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { JobPostingImageUpload } from '@/components/job-postings/JobPostingImageUpload'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  default: ({ fill, sizes, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  ),
}))

const TEST_JOB_POSTING_ID = 'jpst_TEST000000000000000001'
const testImageUrl = `https://abc.supabase.co/storage/v1/object/public/job-postings/${TEST_JOB_POSTING_ID}/images/img1.jpg`

describe('JobPostingImageUpload', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
    global.confirm = vi.fn(() => true)
  })

  it('renders empty state when no images', () => {
    render(
      <JobPostingImageUpload jobPostingId={TEST_JOB_POSTING_ID} initialImages={[]} />
    )

    expect(screen.getByText('写真はまだ登録されていません')).toBeInTheDocument()
    expect(screen.getByText('写真を追加')).toBeInTheDocument()
  })

  it('renders image grid', () => {
    render(
      <JobPostingImageUpload
        jobPostingId={TEST_JOB_POSTING_ID}
        initialImages={[testImageUrl]}
      />
    )

    expect(screen.getByAltText('求人写真 1')).toBeInTheDocument()
    expect(screen.queryByText('写真はまだ登録されていません')).not.toBeInTheDocument()
  })

  it('disables add button when at 6 image limit', () => {
    const images = Array.from(
      { length: 6 },
      (_, i) => `https://abc.supabase.co/storage/v1/object/public/job-postings/test/images/img-${i}.jpg`
    )

    render(
      <JobPostingImageUpload jobPostingId={TEST_JOB_POSTING_ID} initialImages={images} />
    )

    expect(screen.getByText('写真を追加')).toBeDisabled()
    expect(screen.getByText('最大6枚です')).toBeInTheDocument()
  })

  it('uploads image successfully', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        imageUrl: testImageUrl,
        imageUrls: [testImageUrl],
      }),
    })

    render(
      <JobPostingImageUpload jobPostingId={TEST_JOB_POSTING_ID} initialImages={[]} />
    )

    const input = screen.getByLabelText('写真ファイルを選択')
    const file = new File([new ArrayBuffer(1024)], 'photo.jpg', {
      type: 'image/jpeg',
    })

    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `/api/job-postings/${TEST_JOB_POSTING_ID}/photos`,
        expect.objectContaining({ method: 'POST' })
      )
    })
  })

  it('deletes image successfully', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ imageUrls: [] }),
    })

    render(
      <JobPostingImageUpload
        jobPostingId={TEST_JOB_POSTING_ID}
        initialImages={[testImageUrl]}
      />
    )

    const deleteButton = screen.getByLabelText('写真を削除')
    fireEvent.click(deleteButton)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `/api/job-postings/${TEST_JOB_POSTING_ID}/photos`,
        expect.objectContaining({
          method: 'DELETE',
          body: JSON.stringify({ url: testImageUrl }),
        })
      )
    })
  })

  it('shows error for file too large', async () => {
    render(
      <JobPostingImageUpload jobPostingId={TEST_JOB_POSTING_ID} initialImages={[]} />
    )

    const input = screen.getByLabelText('写真ファイルを選択')
    const bigFile = new File([new ArrayBuffer(9_000_000)], 'big.jpg', {
      type: 'image/jpeg',
    })

    fireEvent.change(input, { target: { files: [bigFile] } })

    expect(
      await screen.findByText('ファイルサイズは8MB以下にしてください')
    ).toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('shows error for invalid file type', async () => {
    render(
      <JobPostingImageUpload jobPostingId={TEST_JOB_POSTING_ID} initialImages={[]} />
    )

    const input = screen.getByLabelText('写真ファイルを選択')
    const gifFile = new File([new ArrayBuffer(100)], 'test.gif', {
      type: 'image/gif',
    })

    fireEvent.change(input, { target: { files: [gifFile] } })

    expect(
      await screen.findByText('JPEGまたはPNGのみアップロードできます')
    ).toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
