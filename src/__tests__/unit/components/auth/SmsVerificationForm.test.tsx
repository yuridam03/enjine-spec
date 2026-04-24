import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { SmsVerificationForm } from '@/components/auth/SmsVerificationForm'

// Mock next/navigation
const mockRefresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}))

// Mock next/image
vi.mock('next/image', () => ({
  default: ({
    unoptimized,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean }) => {
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    return <img data-unoptimized={unoptimized ? 'true' : 'false'} {...props} />
  },
}))

// Mock fetch
const mockFetch = vi.fn()
global.fetch = mockFetch

describe('SmsVerificationForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const defaultProps = {
    displayName: 'テストユーザー',
    avatarUrl: 'https://example.com/avatar.png',
  }

  describe('Phase 1: Phone number input', () => {
    it('renders phone number input and send button', () => {
      render(<SmsVerificationForm {...defaultProps} />)
      expect(screen.getByPlaceholderText('090-1234-5678')).toBeInTheDocument()
      expect(screen.getByText('認証コードを送信')).toBeInTheDocument()
    })

    it('displays LINE profile name and avatar', () => {
      render(<SmsVerificationForm {...defaultProps} />)
      expect(screen.getByText('テストユーザー')).toBeInTheDocument()
      expect(screen.getByAltText('テストユーザー')).toHaveAttribute('src', 'https://example.com/avatar.png')
      expect(screen.getByAltText('テストユーザー')).toHaveAttribute('data-unoptimized', 'true')
    })

    it('validates phone number - rejects invalid numbers', async () => {
      render(<SmsVerificationForm {...defaultProps} />)
      const input = screen.getByPlaceholderText('090-1234-5678')
      const button = screen.getByText('認証コードを送信')

      fireEvent.change(input, { target: { value: '1234' } })
      fireEvent.click(button)

      await waitFor(() => {
        expect(
          screen.getByText('070/080/090で始まる11桁の携帯電話番号を入力してください'),
        ).toBeInTheDocument()
      })
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('validates phone number - rejects 050 prefix', async () => {
      render(<SmsVerificationForm {...defaultProps} />)
      const input = screen.getByPlaceholderText('090-1234-5678')
      const button = screen.getByText('認証コードを送信')

      fireEvent.change(input, { target: { value: '05012345678' } })
      fireEvent.click(button)

      await waitFor(() => {
        expect(
          screen.getByText('070/080/090で始まる11桁の携帯電話番号を入力してください'),
        ).toBeInTheDocument()
      })
    })

    it('accepts valid phone number and calls SMS send API', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      })

      render(<SmsVerificationForm {...defaultProps} />)
      const input = screen.getByPlaceholderText('090-1234-5678')
      const button = screen.getByText('認証コードを送信')

      fireEvent.change(input, { target: { value: '09012345678' } })
      fireEvent.click(button)

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/auth/sms/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phoneNumber: '09012345678' }),
        })
      })
    })

    it('disables send button during submission', async () => {
      let resolvePromise: (v: unknown) => void
      mockFetch.mockReturnValueOnce(
        new Promise((resolve) => {
          resolvePromise = resolve
        }),
      )

      render(<SmsVerificationForm {...defaultProps} />)
      const input = screen.getByPlaceholderText('090-1234-5678')
      const button = screen.getByText('認証コードを送信')

      fireEvent.change(input, { target: { value: '09012345678' } })
      fireEvent.click(button)

      await waitFor(() => {
        expect(screen.getByText('送信中...')).toBeDisabled()
      })

      resolvePromise!({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      })
    })

    it('shows error for 409 (duplicate phone)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: () => Promise.resolve({ error: 'PHONE_ALREADY_REGISTERED' }),
      })

      render(<SmsVerificationForm {...defaultProps} />)
      const input = screen.getByPlaceholderText('090-1234-5678')
      fireEvent.change(input, { target: { value: '09012345678' } })
      fireEvent.click(screen.getByText('認証コードを送信'))

      await waitFor(() => {
        expect(
          screen.getByText('この電話番号は既に登録されています'),
        ).toBeInTheDocument()
      })
    })

    it('shows error for 429 (rate limit)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: () => Promise.resolve({ error: 'RATE_LIMIT_EXCEEDED' }),
      })

      render(<SmsVerificationForm {...defaultProps} />)
      const input = screen.getByPlaceholderText('090-1234-5678')
      fireEvent.change(input, { target: { value: '09012345678' } })
      fireEvent.click(screen.getByText('認証コードを送信'))

      await waitFor(() => {
        expect(
          screen.getByText('しばらく待ってから再度お試しください'),
        ).toBeInTheDocument()
      })
    })
  })

  describe('Phase 2: Code verification', () => {
    async function goToPhase2() {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      })

      render(<SmsVerificationForm {...defaultProps} />)
      const input = screen.getByPlaceholderText('090-1234-5678')
      fireEvent.change(input, { target: { value: '09012345678' } })
      fireEvent.click(screen.getByText('認証コードを送信'))

      await waitFor(() => {
        expect(screen.getByText(/に認証コードを送信しました/)).toBeInTheDocument()
      })
    }

    it('shows masked phone number and OTP input after send', async () => {
      await goToPhase2()
      expect(screen.getByText(/090-\*\*\*\*-5678/)).toBeInTheDocument()
      expect(screen.getByText('認証する')).toBeInTheDocument()
    })

    it('shows countdown timer', async () => {
      await goToPhase2()
      // Timer should display with initial value (5:00) and resend button should be disabled
      expect(screen.getByText(/残り時間/)).toBeInTheDocument()
      expect(screen.getByText(/5:00/)).toBeInTheDocument()
      expect(screen.getByText(/再送する/)).toBeDisabled()
    })

    it('calls verify API on submit', async () => {
      await goToPhase2()

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      })

      // Paste 6-digit code
      const otpInputs = screen.getAllByRole('textbox')
      fireEvent.paste(otpInputs[0], {
        clipboardData: { getData: () => '123456' },
      })
      fireEvent.click(screen.getByText('認証する'))

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/auth/sms/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phoneNumber: '09012345678', code: '123456' }),
        })
      })
    })

    it('calls router.refresh() on successful verification', async () => {
      await goToPhase2()

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      })

      const otpInputs = screen.getAllByRole('textbox')
      fireEvent.paste(otpInputs[0], {
        clipboardData: { getData: () => '123456' },
      })
      fireEvent.click(screen.getByText('認証する'))

      await waitFor(() => {
        expect(mockRefresh).toHaveBeenCalled()
      })
    })

    it('shows error for invalid code (400)', async () => {
      await goToPhase2()

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: () => Promise.resolve({ error: 'INVALID_CODE' }),
      })

      const otpInputs = screen.getAllByRole('textbox')
      fireEvent.paste(otpInputs[0], {
        clipboardData: { getData: () => '123456' },
      })
      fireEvent.click(screen.getByText('認証する'))

      await waitFor(() => {
        expect(
          screen.getByText('認証コードが正しくありません'),
        ).toBeInTheDocument()
      })
    })

    it('shows error for expired code (410)', async () => {
      await goToPhase2()

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 410,
        json: () => Promise.resolve({ error: 'CODE_EXPIRED' }),
      })

      const otpInputs = screen.getAllByRole('textbox')
      fireEvent.paste(otpInputs[0], {
        clipboardData: { getData: () => '123456' },
      })
      fireEvent.click(screen.getByText('認証する'))

      await waitFor(() => {
        expect(
          screen.getByText('認証コードの有効期限が切れました。再送してください'),
        ).toBeInTheDocument()
      })
    })

    it('redirects to login on 401', async () => {
      await goToPhase2()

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

      const otpInputs = screen.getAllByRole('textbox')
      fireEvent.paste(otpInputs[0], {
        clipboardData: { getData: () => '123456' },
      })
      fireEvent.click(screen.getByText('認証する'))

      await waitFor(() => {
        expect(window.location.href).toBe('/auth/login')
      })
    })

    it('disables resend button until timer reaches 0', async () => {
      await goToPhase2()
      const resendButton = screen.getByText(/再送する/)
      expect(resendButton).toBeDisabled()
    })

    it('allows going back to phone input', async () => {
      await goToPhase2()
      fireEvent.click(screen.getByText('電話番号を変更する'))
      expect(screen.getByPlaceholderText('090-1234-5678')).toBeInTheDocument()
    })
  })
})
