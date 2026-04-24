import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ReviewForm } from '@/components/reviews/ReviewForm'

describe('ReviewForm', () => {
  const defaultProps = {
    projectId: 'prj_test123',
    eligibleTargets: [{ id: 'cmp_target1', name: 'ターゲット企業A' }],
    onSuccess: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
  })

  describe('rendering', () => {
    it('renders star rating input', () => {
      render(<ReviewForm {...defaultProps} />)
      const buttons = screen.getAllByRole('button')
      // 5 star buttons + 1 submit button
      expect(buttons.length).toBeGreaterThanOrEqual(6)
    })

    it('renders comment textarea with placeholder', () => {
      render(<ReviewForm {...defaultProps} />)
      expect(screen.getByPlaceholderText('取引の感想やコメントを入力してください（任意）')).toBeInTheDocument()
    })

    it('renders submit button', () => {
      render(<ReviewForm {...defaultProps} />)
      expect(screen.getByRole('button', { name: 'レビューを投稿する' })).toBeInTheDocument()
    })

    it('submit button is disabled when rating is not selected', () => {
      render(<ReviewForm {...defaultProps} />)
      expect(screen.getByRole('button', { name: 'レビューを投稿する' })).toBeDisabled()
    })
  })

  describe('target selection', () => {
    it('does not show target selection when only 1 eligible target', () => {
      render(<ReviewForm {...defaultProps} />)
      expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    })

    it('shows radio buttons when multiple eligible targets', () => {
      render(
        <ReviewForm
          {...defaultProps}
          eligibleTargets={[
            { id: 'cmp_target1', name: 'ターゲット企業A' },
            { id: 'cmp_target2', name: 'ターゲット企業B' },
          ]}
        />
      )
      const radios = screen.getAllByRole('radio')
      expect(radios).toHaveLength(2)
    })
  })

  describe('character count', () => {
    it('shows character count when typing', () => {
      render(<ReviewForm {...defaultProps} />)
      const textarea = screen.getByPlaceholderText('取引の感想やコメントを入力してください（任意）')
      fireEvent.change(textarea, { target: { value: 'テスト' } })
      expect(screen.getByText('3 / 1000')).toBeInTheDocument()
    })
  })

  describe('form submission', () => {
    it('enables submit button after selecting a rating', () => {
      render(<ReviewForm {...defaultProps} />)
      // Click 4th star
      const starButtons = screen.getAllByRole('button').filter(b => b.getAttribute('aria-label')?.includes('つ星'))
      fireEvent.click(starButtons[3])
      expect(screen.getByRole('button', { name: 'レビューを投稿する' })).not.toBeDisabled()
    })

    it('submits review with correct data', async () => {
      const onSuccess = vi.fn()
      ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ review: { id: 'rev_1' } }),
      })

      render(<ReviewForm {...defaultProps} onSuccess={onSuccess} />)

      // Select rating
      const starButtons = screen.getAllByRole('button').filter(b => b.getAttribute('aria-label')?.includes('つ星'))
      fireEvent.click(starButtons[3]) // 4 stars

      // Type comment
      const textarea = screen.getByPlaceholderText('取引の感想やコメントを入力してください（任意）')
      fireEvent.change(textarea, { target: { value: '良い取引でした' } })

      // Submit
      fireEvent.click(screen.getByRole('button', { name: 'レビューを投稿する' }))

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith('/api/reviews', expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            projectId: 'prj_test123',
            targetCompanyId: 'cmp_target1',
            rating: 4,
            comment: '良い取引でした',
          }),
        }))
      })

      await waitFor(() => {
        expect(onSuccess).toHaveBeenCalled()
      })
    })

    it('shows error message on API failure', async () => {
      ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: 'Already reviewed this project' }),
      })

      render(<ReviewForm {...defaultProps} />)

      // Select rating
      const starButtons = screen.getAllByRole('button').filter(b => b.getAttribute('aria-label')?.includes('つ星'))
      fireEvent.click(starButtons[0])

      // Submit
      fireEvent.click(screen.getByRole('button', { name: 'レビューを投稿する' }))

      await waitFor(() => {
        expect(screen.getByText('Already reviewed this project')).toBeInTheDocument()
      })
    })

    it('disables submit button during submission', async () => {
      let resolvePromise: (value: unknown) => void
      ;(global.fetch as ReturnType<typeof vi.fn>).mockReturnValueOnce(
        new Promise(resolve => { resolvePromise = resolve })
      )

      render(<ReviewForm {...defaultProps} />)

      const starButtons = screen.getAllByRole('button').filter(b => b.getAttribute('aria-label')?.includes('つ星'))
      fireEvent.click(starButtons[0])

      fireEvent.click(screen.getByRole('button', { name: 'レビューを投稿する' }))

      await waitFor(() => {
        expect(screen.getByRole('button', { name: '送信中...' })).toBeDisabled()
      })

      // Resolve to clean up
      resolvePromise!({ ok: true, json: () => Promise.resolve({ review: { id: 'rev_1' } }) })
    })
  })
})
