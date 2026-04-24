import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ProfileEditForm } from '@/components/profile/ProfileEditForm'

const mockRefresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}))

const mockUser = {
  displayName: '山田 太郎',
  jobCategory: '大工',
  qualifications: ['一級建築士', '電気工事士'],
}

describe('ProfileEditForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
  })

  it('renders with initial values', () => {
    render(<ProfileEditForm user={mockUser} />)

    expect(screen.getByDisplayValue('山田 太郎')).toBeInTheDocument()
    expect(screen.getByDisplayValue('大工')).toBeInTheDocument()
    expect(screen.getByText('一級建築士')).toBeInTheDocument()
    expect(screen.getByText('電気工事士')).toBeInTheDocument()
  })

  it('renders with null jobCategory as empty string', () => {
    render(
      <ProfileEditForm user={{ ...mockUser, jobCategory: null }} />
    )
    const jobInput = screen.getByPlaceholderText('大工')
    expect((jobInput as HTMLInputElement).value).toBe('')
  })

  it('shows validation error when displayName is empty', async () => {
    render(<ProfileEditForm user={mockUser} />)

    const nameInput = screen.getByDisplayValue('山田 太郎')
    fireEvent.change(nameInput, { target: { value: '' } })

    const submitButton = screen.getByRole('button', { name: '保存' })
    fireEvent.click(submitButton)

    expect(await screen.findByText('氏名は必須です')).toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('calls PATCH /api/users/me on submit', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        user: {
          displayName: '山田 太郎',
          jobCategory: '大工',
          qualifications: ['一級建築士', '電気工事士'],
        },
      }),
    })

    render(<ProfileEditForm user={mockUser} />)

    const submitButton = screen.getByRole('button', { name: '保存' })
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/users/me',
        expect.objectContaining({
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
        })
      )
    })
  })

  it('shows success message after successful save', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ user: mockUser }),
    })

    render(<ProfileEditForm user={mockUser} />)

    const submitButton = screen.getByRole('button', { name: '保存' })
    fireEvent.click(submitButton)

    expect(await screen.findByText('保存しました')).toBeInTheDocument()
  })

  it('shows server error on 400 response', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: 'displayName is required' }),
    })

    render(<ProfileEditForm user={mockUser} />)

    const submitButton = screen.getByRole('button', { name: '保存' })
    fireEvent.click(submitButton)

    expect(
      await screen.findByText('displayName is required')
    ).toBeInTheDocument()
  })

  it('shows generic error on 500 response', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 500,
    })

    render(<ProfileEditForm user={mockUser} />)

    const submitButton = screen.getByRole('button', { name: '保存' })
    fireEvent.click(submitButton)

    expect(
      await screen.findByText('保存に失敗しました。再度お試しください')
    ).toBeInTheDocument()
  })

  it('disables submit button while submitting', async () => {
    let resolvePromise: (v: unknown) => void
    ;(global.fetch as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePromise = resolve
      })
    )

    render(<ProfileEditForm user={mockUser} />)

    const submitButton = screen.getByRole('button', { name: '保存' })
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '保存中...' })).toBeDisabled()
    })

    resolvePromise!({ ok: true, json: async () => ({ user: mockUser }) })

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '保存' })).not.toBeDisabled()
    })
  })
})
