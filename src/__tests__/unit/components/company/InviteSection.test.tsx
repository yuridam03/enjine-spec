import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { InviteSection } from '@/components/company/InviteSection'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

const defaultProps = {
  companyId: 'cmp_SEED000000000000000001',
  initialInviteCode: 'ABCD1234',
  initialInviteUrl: 'https://app.example.com/auth/register?invite=ABCD1234',
}

describe('InviteSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders invite code and URL', () => {
    render(<InviteSection {...defaultProps} />)
    expect(screen.getByDisplayValue('ABCD1234')).toBeInTheDocument()
    expect(
      screen.getByDisplayValue('https://app.example.com/auth/register?invite=ABCD1234')
    ).toBeInTheDocument()
  })

  it('shows copy buttons', () => {
    render(<InviteSection {...defaultProps} />)
    const copyButtons = screen.getAllByText('コピー')
    expect(copyButtons).toHaveLength(2)
  })

  it('shows regenerate button', () => {
    render(<InviteSection {...defaultProps} />)
    expect(screen.getByText('コードを再生成する')).toBeInTheDocument()
  })

  it('calls regenerate API on confirm', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          inviteCode: 'NEWCODE1',
          inviteUrl: 'https://app.example.com/auth/register?invite=NEWCODE1',
        }),
    })

    render(<InviteSection {...defaultProps} />)
    fireEvent.click(screen.getByText('コードを再生成する'))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        `/api/companies/${defaultProps.companyId}/invite/regenerate`,
        { method: 'POST' }
      )
    })

    await waitFor(() => {
      expect(screen.getByDisplayValue('NEWCODE1')).toBeInTheDocument()
    })
  })

  it('does not call API when confirm is cancelled', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)

    render(<InviteSection {...defaultProps} />)
    fireEvent.click(screen.getByText('コードを再生成する'))

    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('shows error on regeneration failure', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: 'Failed' }),
    })

    render(<InviteSection {...defaultProps} />)
    fireEvent.click(screen.getByText('コードを再生成する'))

    await waitFor(() => {
      expect(
        screen.getByText('再生成に失敗しました。再度お試しください')
      ).toBeInTheDocument()
    })
  })
})
