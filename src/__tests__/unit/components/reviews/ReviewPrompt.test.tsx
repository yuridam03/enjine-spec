import { render, screen, waitFor } from '@testing-library/react'
import { ReviewPrompt } from '@/components/reviews/ReviewPrompt'

describe('ReviewPrompt', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
  })

  it('shows skeleton while loading', () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      new Promise(() => {}) // Never resolves — stays loading
    )
    const { container } = render(<ReviewPrompt projectId="prj_test1" />)
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument()
  })

  it('renders nothing when project is not closed', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({
        projectStatus: 'published',
        canReview: false,
        hasReviewed: false,
        existingReview: null,
        eligibleTargets: [],
      }),
    })

    const { container } = render(<ReviewPrompt projectId="prj_test1" />)

    await waitFor(() => {
      expect(container.querySelector('.animate-pulse')).not.toBeInTheDocument()
    })
    // Should render nothing
    expect(container.firstChild).toBeNull()
  })

  it('skips fetch when server-provided projectStatus is not closed', async () => {
    const { container } = render(
      <ReviewPrompt projectId="prj_test1" projectStatus="published" />
    )

    await waitFor(() => {
      expect(global.fetch).not.toHaveBeenCalled()
      expect(container.firstChild).toBeNull()
    })
  })

  it('renders nothing when canReview=false and hasReviewed=false', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({
        projectStatus: 'closed',
        canReview: false,
        hasReviewed: false,
        existingReview: null,
        eligibleTargets: [],
      }),
    })

    const { container } = render(<ReviewPrompt projectId="prj_test1" />)

    await waitFor(() => {
      expect(container.querySelector('.animate-pulse')).not.toBeInTheDocument()
    })
    expect(container.firstChild).toBeNull()
  })

  it('shows review form when canReview=true', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({
        projectStatus: 'closed',
        canReview: true,
        hasReviewed: false,
        existingReview: null,
        eligibleTargets: [{ id: 'cmp_t1', name: 'テスト企業' }],
      }),
    })

    render(<ReviewPrompt projectId="prj_test1" />)

    await waitFor(() => {
      expect(screen.getByText('レビューを投稿する')).toBeInTheDocument()
    })
    expect(screen.getByText('評価を選択してください')).toBeInTheDocument()
  })

  it('shows existing review when hasReviewed=true', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({
        projectStatus: 'closed',
        canReview: false,
        hasReviewed: true,
        existingReview: {
          id: 'rev_1',
          targetCompanyId: 'cmp_t1',
          targetCompanyName: 'テスト企業',
          rating: 4,
          comment: '素晴らしい取引でした',
          createdAt: '2026-03-14T00:00:00Z',
        },
        eligibleTargets: [],
      }),
    })

    render(<ReviewPrompt projectId="prj_test1" />)

    await waitFor(() => {
      expect(screen.getByText('投稿済みレビュー')).toBeInTheDocument()
    })
    expect(screen.getByText('素晴らしい取引でした')).toBeInTheDocument()
    expect(screen.getByText('テスト企業')).toBeInTheDocument()
  })

  it('renders nothing on fetch error (silent failure)', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Unauthorized' }),
    })

    const { container } = render(<ReviewPrompt projectId="prj_test1" />)

    await waitFor(() => {
      expect(container.querySelector('.animate-pulse')).not.toBeInTheDocument()
    })
    expect(container.firstChild).toBeNull()
  })

  it('fetches when projectStatus changes to closed', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({
        projectStatus: 'closed',
        canReview: false,
        hasReviewed: false,
        existingReview: null,
        eligibleTargets: [],
      }),
    })

    const { rerender } = render(
      <ReviewPrompt projectId="prj_abc123" projectStatus="published" />
    )

    await waitFor(() => {
      expect(global.fetch).not.toHaveBeenCalled()
    })

    rerender(<ReviewPrompt projectId="prj_abc123" projectStatus="closed" />)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(1)
    })
    expect(global.fetch).toHaveBeenCalledWith('/api/projects/prj_abc123/review-status')
  })

  it('clears stale status when a refetch for another project fails', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          projectStatus: 'closed',
          canReview: true,
          hasReviewed: false,
          existingReview: null,
          eligibleTargets: [{ id: 'cmp_t1', name: 'テスト企業' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: 'Unauthorized' }),
      })

    const { rerender, container } = render(
      <ReviewPrompt projectId="prj_test1" projectStatus="closed" />
    )

    await waitFor(() => {
      expect(screen.getByText('レビューを投稿する')).toBeInTheDocument()
    })

    rerender(<ReviewPrompt projectId="prj_test2" projectStatus="closed" />)

    await waitFor(() => {
      expect(container.firstChild).toBeNull()
    })
    expect(screen.queryByText('レビューを投稿する')).not.toBeInTheDocument()
  })

  it('fetches review status with correct projectId', () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      new Promise(() => {}) // Keep pending to avoid post-assert state updates in the test
    )

    render(<ReviewPrompt projectId="prj_abc123" />)

    expect(global.fetch).toHaveBeenCalledWith('/api/projects/prj_abc123/review-status')
  })
})
