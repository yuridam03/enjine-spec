import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { IdentityVerificationSection } from '@/components/company/IdentityVerificationSection'
import type { VerificationStatus } from '@/types/domain'

describe('IdentityVerificationSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
  })

  // --- status: none ---

  it('shows start button when status is none and user is admin', () => {
    render(
      <IdentityVerificationSection
        identityVerificationStatus="none"
        userRole="admin"
      />
    )

    expect(screen.getByText('未実施')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '本人確認を開始' })).toBeInTheDocument()
    expect(
      screen.getByText(/認証済みバッジが表示され/)
    ).toBeInTheDocument()
  })

  it('shows admin-only message when status is none and user is member', () => {
    render(
      <IdentityVerificationSection
        identityVerificationStatus="none"
        userRole="member"
      />
    )

    expect(screen.getByText('未実施')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(
      screen.getByText('本人確認は企業の管理者のみ実施できます。')
    ).toBeInTheDocument()
  })

  // --- status: pending ---

  it('shows pending status with no button', () => {
    render(
      <IdentityVerificationSection
        identityVerificationStatus="pending"
        userRole="admin"
      />
    )

    expect(screen.getByText('審査中')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText(/審査中です/)).toBeInTheDocument()
  })

  // --- status: verified ---

  it('shows verified status with no button', () => {
    render(
      <IdentityVerificationSection
        identityVerificationStatus="verified"
        userRole="admin"
      />
    )

    expect(screen.getByText('認証済み')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText(/本人確認が完了しています/)).toBeInTheDocument()
  })

  // --- status: failed ---

  it('shows retry button when status is failed and user is admin', () => {
    render(
      <IdentityVerificationSection
        identityVerificationStatus="failed"
        userRole="admin"
      />
    )

    expect(screen.getByText('失敗')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '本人確認を再試行' })
    ).toBeInTheDocument()
  })

  it('shows failed status without button when user is member', () => {
    render(
      <IdentityVerificationSection
        identityVerificationStatus="failed"
        userRole="member"
      />
    )

    expect(screen.getByText('失敗')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  // --- unknown status fallback ---

  it('falls back to none config for unknown status', () => {
    render(
      <IdentityVerificationSection
        identityVerificationStatus={'unknown_value' as VerificationStatus}
        userRole="admin"
      />
    )

    // Falls back to none config
    expect(screen.getByText('未実施')).toBeInTheDocument()
  })

  // --- button click: success ---

  it('calls API and redirects on successful button click', async () => {
    const mockUrl = 'https://verify.stripe.com/test-session'
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ url: mockUrl }),
    })

    // Mock window.location.href assignment
    const originalLocation = window.location
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { ...originalLocation, href: '' },
    })

    render(
      <IdentityVerificationSection
        identityVerificationStatus="none"
        userRole="admin"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '本人確認を開始' }))

    // Shows loading state
    expect(screen.getByRole('button', { name: '処理中...' })).toBeDisabled()

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/identity/create-session', {
        method: 'POST',
      })
    })

    await waitFor(() => {
      expect(window.location.href).toBe(mockUrl)
    })

    // Restore
    Object.defineProperty(window, 'location', {
      writable: true,
      value: originalLocation,
    })
  })

  // --- button click: API error ---

  it('shows error message when API returns error', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: '企業が仮登録状態です' }),
    })

    render(
      <IdentityVerificationSection
        identityVerificationStatus="none"
        userRole="admin"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '本人確認を開始' }))

    await waitFor(() => {
      expect(screen.getByText('企業が仮登録状態です')).toBeInTheDocument()
    })

    // Button should be re-enabled
    expect(screen.getByRole('button', { name: '本人確認を開始' })).toBeEnabled()
  })

  // --- button click: missing URL ---

  it('shows error when API returns success but no url', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      json: async () => ({}),
    })

    render(
      <IdentityVerificationSection
        identityVerificationStatus="none"
        userRole="admin"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '本人確認を開始' }))

    await waitFor(() => {
      expect(
        screen.getByText('本人確認URLの取得に失敗しました。再度お試しください')
      ).toBeInTheDocument()
    })
  })

  // --- button click: network error ---

  it('shows generic error message on network failure', async () => {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('Network error')
    )

    render(
      <IdentityVerificationSection
        identityVerificationStatus="none"
        userRole="admin"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '本人確認を開始' }))

    await waitFor(() => {
      expect(
        screen.getByText('本人確認の開始に失敗しました。再度お試しください')
      ).toBeInTheDocument()
    })
  })
})
