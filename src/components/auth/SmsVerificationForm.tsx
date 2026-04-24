'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { OtpInput } from '@/components/ui/OtpInput'

interface SmsVerificationFormProps {
  displayName: string
  avatarUrl: string | null
}

const TIMER_SECONDS = 300 // 5 minutes

function formatPhone(input: string): string {
  const digits = input.replace(/\D/g, '')
  if (digits.length <= 3) return digits
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}`
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const prefix = digits.slice(0, 3)
  const suffix = digits.slice(-4)
  return `${prefix}-****-${suffix}`
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '')
  return /^0[789]0\d{8}$/.test(digits)
}

export function SmsVerificationForm({
  displayName,
  avatarUrl,
}: SmsVerificationFormProps) {
  const router = useRouter()
  const [phase, setPhase] = useState<'phone' | 'code'>('phone')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [timer, setTimer] = useState(0)

  // Countdown timer
  useEffect(() => {
    if (timer <= 0) return
    const interval = setInterval(() => setTimer((t) => t - 1), 1000)
    return () => clearInterval(interval)
  }, [timer])

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 11)
    setPhoneNumber(raw)
    e.target.value = formatPhone(raw)
    setError(null)
  }

  const handleSendCode = useCallback(async () => {
    if (isSending) return

    const digits = phoneNumber.replace(/\D/g, '')
    if (!isValidPhone(digits)) {
      setError('070/080/090で始まる11桁の携帯電話番号を入力してください')
      return
    }

    setIsSending(true)
    setError(null)

    try {
      const res = await fetch('/api/auth/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: digits }),
      })

      if (res.ok) {
        setPhase('code')
        setTimer(TIMER_SECONDS)
        setOtpCode('')
        return
      }

      if (res.status === 409) {
        setError('この電話番号は既に登録されています')
      } else if (res.status === 429) {
        setError('しばらく待ってから再度お試しください')
      } else if (res.status === 401 || res.status === 403) {
        window.location.href = '/auth/login'
      } else {
        setError('送信に失敗しました。再度お試しください')
      }
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setIsSending(false)
    }
  }, [isSending, phoneNumber])

  const handleVerify = useCallback(async () => {
    if (isVerifying || otpCode.length !== 6) return

    setIsVerifying(true)
    setError(null)

    try {
      const res = await fetch('/api/auth/sms/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: phoneNumber.replace(/\D/g, ''),
          code: otpCode,
        }),
      })

      if (res.ok) {
        router.refresh()
        return
      }

      if (res.status === 400) {
        setError('認証コードが正しくありません')
      } else if (res.status === 401 || res.status === 403) {
        window.location.href = '/auth/login'
      } else if (res.status === 410) {
        setError('認証コードの有効期限が切れました。再送してください')
      } else if (res.status === 429) {
        setError('しばらく待ってから再度お試しください')
      } else {
        setError('認証に失敗しました')
      }
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setIsVerifying(false)
    }
  }, [isVerifying, otpCode, phoneNumber, router])

  const handleResend = useCallback(async () => {
    if (timer > 0 || isSending) return

    setIsSending(true)
    setError(null)

    try {
      const res = await fetch('/api/auth/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: phoneNumber.replace(/\D/g, '') }),
      })

      if (res.ok) {
        setTimer(TIMER_SECONDS)
        setOtpCode('')
      } else if (res.status === 429) {
        setError('しばらく待ってから再度お試しください')
      } else {
        setError('再送信に失敗しました')
      }
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setIsSending(false)
    }
  }, [timer, isSending, phoneNumber])

  const handleBackToPhone = () => {
    setPhase('phone')
    setError(null)
    setOtpCode('')
    setTimer(0)
  }

  return (
    <div className="space-y-6">
      {/* LINE profile */}
      <div className="flex items-center justify-center gap-3">
        {avatarUrl && (
          <Image
            src={avatarUrl}
            alt={displayName}
            width={40}
            height={40}
            className="rounded-full"
            unoptimized
          />
        )}
        <span className="text-sm font-medium text-stone-700">{displayName}</span>
      </div>

      {/* Step indicator */}
      <div className="flex items-center justify-center gap-2 text-sm text-stone-500">
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            phase === 'phone' || phase === 'code'
              ? 'bg-brand-primary-light text-brand-primary'
              : 'bg-stone-100 text-stone-500'
          }`}
        >
          SMS認証
        </span>
        <span className="text-stone-300">→</span>
        <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-500">
          企業設定
        </span>
      </div>

      {phase === 'phone' ? (
        /* Phase 1: Phone number input */
        <div className="space-y-4">
          <div>
            <label
              htmlFor="phone"
              className="mb-1 block text-sm font-medium text-stone-700"
            >
              携帯電話番号
            </label>
            <input
              id="phone"
              type="tel"
              inputMode="tel"
              placeholder="090-1234-5678"
              defaultValue={formatPhone(phoneNumber)}
              onChange={handlePhoneChange}
              className="w-full rounded-md border border-stone-300 px-4 py-3 text-base focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none"
            />
          </div>

          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}

          <button
            onClick={handleSendCode}
            disabled={isSending}
            className="w-full rounded-md bg-brand-primary py-3 text-base font-semibold text-white transition-colors hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:bg-stone-400"
          >
            {isSending ? '送信中...' : '認証コードを送信'}
          </button>
        </div>
      ) : (
        /* Phase 2: OTP code input */
        <div className="space-y-4">
          <div className="rounded-md bg-stone-50 p-3 text-center">
            <p className="text-sm text-stone-600">
              <span className="font-mono font-semibold text-stone-900">
                {maskPhone(phoneNumber)}
              </span>{' '}
              に認証コードを送信しました
            </p>
          </div>

          <OtpInput
            onChange={(code) => setOtpCode(code)}
            disabled={isVerifying}
            error={!!error}
          />

          <div className="text-center">
            <span className="text-sm text-stone-500">
              残り時間: <span className="font-mono font-semibold">{formatTimer(timer)}</span>
            </span>
          </div>

          {error && (
            <p className="text-center text-sm text-red-600">{error}</p>
          )}

          <button
            onClick={handleVerify}
            disabled={isVerifying || otpCode.length !== 6}
            className="w-full rounded-md bg-brand-primary py-3 text-base font-semibold text-white transition-colors hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:bg-stone-400"
          >
            {isVerifying ? '認証中...' : '認証する'}
          </button>

          <div className="flex items-center justify-center gap-4 text-sm">
            <button
              onClick={handleResend}
              disabled={timer > 0 || isSending}
              className="text-brand-primary hover:underline disabled:cursor-not-allowed disabled:text-stone-400 disabled:no-underline"
            >
              {isSending ? '送信中...' : '再送する'}
            </button>
            <span className="text-stone-300">|</span>
            <button
              onClick={handleBackToPhone}
              className="text-brand-primary hover:underline"
            >
              電話番号を変更する
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
