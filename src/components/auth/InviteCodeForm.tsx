'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { InitialConsentSection } from './InitialConsentSection'
import {
  createInitialConsentState,
  validateInitialConsents,
  type InitialConsentErrors,
  type InitialConsentKey,
} from './initialConsent'

export function InviteCodeForm() {
  const router = useRouter()
  const [inviteCode, setInviteCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [consents, setConsents] = useState(createInitialConsentState)
  const [consentErrors, setConsentErrors] = useState<InitialConsentErrors>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleConsentToggle = (key: InitialConsentKey, checked: boolean) => {
    setConsents((prev) => ({ ...prev, [key]: checked }))
    setConsentErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (isSubmitting) return

      const trimmed = inviteCode.trim()
      if (!trimmed) {
        setError('招待コードを入力してください')
        return
      }

      const nextConsentErrors = validateInitialConsents(consents)
      setConsentErrors(nextConsentErrors)
      if (Object.keys(nextConsentErrors).length > 0) {
        return
      }

      setIsSubmitting(true)
      setError(null)

      try {
        const res = await fetch('/api/companies/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ inviteCode: trimmed }),
        })

        if (res.ok) {
          router.refresh()
          return
        }

        if (res.status === 404) {
          setError('招待コードが見つかりません')
        } else if (res.status === 409) {
          // JWT might be stale - refresh to check
          router.refresh()
        } else if (res.status === 401 || res.status === 403) {
          window.location.href = '/auth/login'
        } else {
          setError('エラーが発生しました。再度お試しください')
        }
      } catch {
        setError('通信エラーが発生しました')
      } finally {
        setIsSubmitting(false)
      }
    },
    [consents, inviteCode, isSubmitting, router],
  )

  return (
    <div className="space-y-4">
      <h2 className="text-center text-lg font-bold text-stone-900">
        招待コードを入力
      </h2>
      <p className="text-center text-sm text-stone-600">
        企業の管理者から受け取った招待コードを入力してください
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="inviteCode"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            招待コード
          </label>
          <input
            id="inviteCode"
            type="text"
            value={inviteCode}
            onChange={(e) => {
              setInviteCode(e.target.value)
              setError(null)
            }}
            placeholder="招待コードを入力"
            className="w-full rounded-md border border-stone-300 px-4 py-3 text-base focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none"
            autoComplete="off"
          />
        </div>

        <InitialConsentSection
          consents={consents}
          errors={consentErrors}
          onToggle={handleConsentToggle}
        />

        {error && (
          <p className="text-sm text-red-600">{error}</p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-md bg-brand-primary py-3 text-base font-semibold text-white transition-colors hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:bg-stone-400"
        >
          {isSubmitting ? '参加中...' : '参加する'}
        </button>
      </form>
    </div>
  )
}
