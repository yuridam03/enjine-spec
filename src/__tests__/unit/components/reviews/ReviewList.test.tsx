import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ReviewList } from '@/components/reviews/ReviewList'

describe('ReviewList', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
  })

  const mockReviewsResponse = {
    reviews: [
      {
        id: 'rev_1',
        projectId: 'prj_1',
        projectTitle: 'テスト案件A',
        reviewerCompanyId: 'cmp_r1',
        reviewerCompanyName: 'レビュアー企業A',
        reviewerCompanyLogoUrl: null,
        targetCompanyId: 'cmp_t1',
        rating: 5,
        comment: '素晴らしい取引でした',
        createdAt: '2026-03-14T00:00:00Z',
      },
      {
        id: 'rev_2',
        projectId: 'prj_2',
        projectTitle: 'テスト案件B',
        reviewerCompanyId: 'cmp_r2',
        reviewerCompanyName: 'レビュアー企業B',
        reviewerCompanyLogoUrl: 'https://example.com/logo.png',
        targetCompanyId: 'cmp_t1',
        rating: 3,
        comment: null,
        createdAt: '2026-03-13T00:00:00Z',
      },
    ],
    nextCursor: null,
    averageRating: 4.0,
    totalReviewCount: 2,
  }

  it('shows skeleton while loading', () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      new Promise(() => {})
    )
    const { container } = render(<ReviewList companyId="cmp_test1" />)
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument()
  })

  it('fetches reviews with correct companyId and limit', () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(mockReviewsResponse),
    })

    render(<ReviewList companyId="cmp_abc123" />)

    expect(global.fetch).toHaveBeenCalledWith('/api/companies/cmp_abc123/reviews?limit=5')
  })

  it('displays average rating and total count in header', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(mockReviewsResponse),
    })

    render(<ReviewList companyId="cmp_test1" />)

    await waitFor(() => {
      expect(screen.getByText(/4\.0/)).toBeInTheDocument()
      expect(screen.getByText(/2件/)).toBeInTheDocument()
    })
  })

  it('displays review cards with company name, project title, comment', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(mockReviewsResponse),
    })

    render(<ReviewList companyId="cmp_test1" />)

    await waitFor(() => {
      expect(screen.getByText('レビュアー企業A')).toBeInTheDocument()
      expect(screen.getByText('テスト案件A')).toBeInTheDocument()
      expect(screen.getByText('素晴らしい取引でした')).toBeInTheDocument()
      expect(screen.getByText('レビュアー企業B')).toBeInTheDocument()
      expect(screen.getByText('テスト案件B')).toBeInTheDocument()
    })
  })

  it('shows initial avatar for companies without logo', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(mockReviewsResponse),
    })

    render(<ReviewList companyId="cmp_test1" />)

    await waitFor(() => {
      // Company A has no logo, should show first character
      expect(screen.getByText('レ')).toBeInTheDocument()
    })
  })

  it('shows "まだレビューはありません" when no reviews', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({
        reviews: [],
        nextCursor: null,
        averageRating: 0,
        totalReviewCount: 0,
      }),
    })

    render(<ReviewList companyId="cmp_test1" />)

    await waitFor(() => {
      expect(screen.getByText('まだレビューはありません')).toBeInTheDocument()
    })
  })

  it('shows "もっと見る" button when nextCursor exists', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({
        ...mockReviewsResponse,
        nextCursor: 'cursor_abc',
      }),
    })

    render(<ReviewList companyId="cmp_test1" />)

    await waitFor(() => {
      expect(screen.getByText('もっと見る')).toBeInTheDocument()
    })
  })

  it('does not show "もっと見る" button when nextCursor is null', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(mockReviewsResponse),
    })

    render(<ReviewList companyId="cmp_test1" />)

    await waitFor(() => {
      expect(screen.getByText('レビュアー企業A')).toBeInTheDocument()
    })
    expect(screen.queryByText('もっと見る')).not.toBeInTheDocument()
  })

  it('loads more reviews when "もっと見る" is clicked', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          ...mockReviewsResponse,
          nextCursor: 'cursor_abc',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          reviews: [
            {
              id: 'rev_3',
              projectId: 'prj_3',
              projectTitle: 'テスト案件C',
              reviewerCompanyId: 'cmp_r3',
              reviewerCompanyName: 'レビュアー企業C',
              reviewerCompanyLogoUrl: null,
              targetCompanyId: 'cmp_t1',
              rating: 4,
              comment: '追加レビュー',
              createdAt: '2026-03-12T00:00:00Z',
            },
          ],
          nextCursor: null,
          averageRating: 4.0,
          totalReviewCount: 3,
        }),
      })

    render(<ReviewList companyId="cmp_test1" />)

    await waitFor(() => {
      expect(screen.getByText('もっと見る')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('もっと見る'))

    await waitFor(() => {
      expect(screen.getByText('レビュアー企業C')).toBeInTheDocument()
      expect(screen.getByText('追加レビュー')).toBeInTheDocument()
    })

    // "もっと見る" should be gone since nextCursor is null
    expect(screen.queryByText('もっと見る')).not.toBeInTheDocument()

    // Second fetch should include cursor
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/companies/cmp_test1/reviews?limit=5&cursor=cursor_abc'
    )
  })

  it('renders nothing on fetch error', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Not found' }),
    })

    const { container } = render(<ReviewList companyId="cmp_test1" />)

    await waitFor(() => {
      expect(container.querySelector('.animate-pulse')).not.toBeInTheDocument()
    })
  })
})
