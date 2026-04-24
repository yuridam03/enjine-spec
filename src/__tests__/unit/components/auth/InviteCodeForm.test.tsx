import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { InviteCodeForm } from '@/components/auth/InviteCodeForm'

const mockRefresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

describe('InviteCodeForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders invite code input and submit button', () => {
    render(<InviteCodeForm />)
    expect(screen.getByPlaceholderText('招待コードを入力')).toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', {
        name: /求人掲載企業・求職者への紹介のために、求職者情報または求人情報を提供すること/,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', {
        name: /ユーザーの興味のある他社サービスの案内のため、当該サービス提供会社にユーザー情報を提供すること/,
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('参加する')).toBeInTheDocument()
  })

  it('shows validation error for empty code', async () => {
    render(<InviteCodeForm />)
    fireEvent.click(screen.getByText('参加する'))

    await waitFor(() => {
      expect(
        screen.getByText('招待コードを入力してください'),
      ).toBeInTheDocument()
    })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('calls API with invite code on submit', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ companyId: '123', companyName: 'Test' }),
    })

    render(<InviteCodeForm />)
    fireEvent.change(screen.getByPlaceholderText('招待コードを入力'), {
      target: { value: 'ABC123' },
    })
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
    fireEvent.click(screen.getByText('参加する'))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/companies/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode: 'ABC123' }),
      })
    })
  })

  it('calls router.refresh() on success', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ companyId: '123', companyName: 'Test' }),
    })

    render(<InviteCodeForm />)
    fireEvent.change(screen.getByPlaceholderText('招待コードを入力'), {
      target: { value: 'ABC123' },
    })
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
    fireEvent.click(screen.getByText('参加する'))

    await waitFor(() => {
      expect(mockRefresh).toHaveBeenCalled()
    })
  })

  it('shows error for 404 (invalid code)', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: () => Promise.resolve({ error: 'INVALID_INVITE_CODE' }),
    })

    render(<InviteCodeForm />)
    fireEvent.change(screen.getByPlaceholderText('招待コードを入力'), {
      target: { value: 'INVALID' },
    })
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
    fireEvent.click(screen.getByText('参加する'))

    await waitFor(() => {
      expect(screen.getByText('招待コードが見つかりません')).toBeInTheDocument()
    })
  })

  it('redirects to login on 401', async () => {
    const mockLocation = { href: '' }
    Object.defineProperty(window, 'location', {
      value: mockLocation,
      writable: true,
      configurable: true,
    })

    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ error: 'Unauthorized' }),
    })

    render(<InviteCodeForm />)
    fireEvent.change(screen.getByPlaceholderText('招待コードを入力'), {
      target: { value: 'CODE' },
    })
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
    fireEvent.click(screen.getByText('参加する'))

    await waitFor(() => {
      expect(window.location.href).toBe('/auth/login')
    })
  })

  it('blocks submit until both consent items are checked', async () => {
    render(<InviteCodeForm />)

    fireEvent.change(screen.getByPlaceholderText('招待コードを入力'), {
      target: { value: 'ABC123' },
    })
    fireEvent.click(screen.getByText('参加する'))

    await waitFor(() => {
      expect(screen.getByText('同意事項を確認してください')).toBeInTheDocument()
      expect(
        screen.getAllByText('この同意は必須です'),
      ).toHaveLength(2)
    })
    expect(mockFetch).not.toHaveBeenCalled()
  })
})
