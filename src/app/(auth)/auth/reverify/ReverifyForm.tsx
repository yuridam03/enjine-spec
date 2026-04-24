'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'

export default function ReverifyForm() {
  const router = useRouter()
  const [code, setCode] = useState<string[]>(Array(6).fill(''))
  const [error, setError] = useState<string | null>(null)
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  const handleInputChange = useCallback(
    (index: number, value: string) => {
      if (!/^\d*$/.test(value)) return

      const newCode = [...code]
      newCode[index] = value.slice(-1)
      setCode(newCode)
      setError(null)

      // Auto-focus next input
      if (value && index < 5) {
        inputRefs.current[index + 1]?.focus()
      }
    },
    [code],
  )

  const handleKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Backspace' && !code[index] && index > 0) {
        inputRefs.current[index - 1]?.focus()
      }
    },
    [code],
  )

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    const newCode = Array(6).fill('')
    for (let i = 0; i < pasted.length; i++) {
      newCode[i] = pasted[i]
    }
    setCode(newCode)
    setError(null)
    const focusIndex = Math.min(pasted.length, 5)
    inputRefs.current[focusIndex]?.focus()
  }, [])

  const handleVerify = async () => {
    const fullCode = code.join('')
    if (fullCode.length !== 6) {
      setError('6桁の認証コードを入力してください')
      return
    }

    setIsVerifying(true)
    setError(null)

    try {
      const res = await fetch('/api/auth/sms/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: fullCode }),
      })

      if (res.ok) {
        router.push('/dashboard')
        return
      }

      const data = await res.json()
      if (res.status === 429) {
        setError('試行回数が多すぎます。しばらくお待ちください。')
      } else {
        setError(data.error || '認証に失敗しました。')
      }
    } catch {
      setError('通信エラーが発生しました。')
    } finally {
      setIsVerifying(false)
    }
  }

  const handleResend = async () => {
    if (resendCooldown > 0 || isResending) return

    setIsResending(true)
    setError(null)

    try {
      // Don't send phone number — server gets it from DB
      const res = await fetch('/api/auth/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })

      if (res.ok) {
        setResendCooldown(60)
        setCode(Array(6).fill(''))
        inputRefs.current[0]?.focus()
      } else {
        const data = await res.json()
        setError(data.error || '再送信に失敗しました。')
      }
    } catch {
      setError('通信エラーが発生しました。')
    } finally {
      setIsResending(false)
    }
  }

  return (
    <div>
      {/* Code input fields */}
      <div className="mb-4 flex justify-center gap-2" onPaste={handlePaste}>
        {code.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              inputRefs.current[i] = el
            }}
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={digit}
            onChange={(e) => handleInputChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            className="h-12 w-12 rounded-md border border-stone-300 text-center text-xl font-semibold focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none"
            aria-label={`認証コード ${i + 1}桁目`}
          />
        ))}
      </div>

      {/* Error message */}
      {error && (
        <p className="mb-4 text-center text-sm text-red-600">{error}</p>
      )}

      {/* Verify button */}
      <button
        onClick={handleVerify}
        disabled={isVerifying || code.join('').length !== 6}
        className="w-full rounded-md bg-brand-primary py-3 text-white font-semibold hover:bg-brand-primary-hover disabled:bg-stone-400 disabled:cursor-not-allowed transition-colors"
      >
        {isVerifying ? '認証中...' : '認証する'}
      </button>

      {/* Resend section */}
      <div className="mt-4 text-center">
        <p className="text-sm text-stone-500">コードが届かない場合</p>
        <button
          onClick={handleResend}
          disabled={resendCooldown > 0 || isResending}
          className="mt-1 text-sm text-brand-primary hover:underline disabled:text-stone-400 disabled:no-underline disabled:cursor-not-allowed"
        >
          {isResending
            ? '送信中...'
            : resendCooldown > 0
              ? `再送信する (${resendCooldown}秒)`
              : '再送信する'}
        </button>
      </div>
    </div>
  )
}
