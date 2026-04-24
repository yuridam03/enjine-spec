'use client'

import { useState } from 'react'
import type { UserRole, VerificationStatus } from '@/types/domain'

export interface AntiSocialCheckApplyButtonProps {
  companyStatus: string
  userRole: UserRole
  antiSocialCheckStatus: VerificationStatus
  antiSocialCheckExpiresAt: string | null
  /** `block` = 企業ページと同じ全幅・文言。`link` = バッジ管理一覧の他バッジ申請リンクに揃えたインライン */
  variant: 'block' | 'link'
}

export function AntiSocialCheckApplyButton({
  companyStatus,
  userRole,
  antiSocialCheckStatus,
  antiSocialCheckExpiresAt,
  variant,
}: AntiSocialCheckApplyButtonProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isExpired =
    antiSocialCheckStatus === 'verified' &&
    antiSocialCheckExpiresAt &&
    new Date(antiSocialCheckExpiresAt) < new Date()

  const canApply =
    userRole === 'admin' &&
    companyStatus === 'active' &&
    (antiSocialCheckStatus === 'none' ||
      antiSocialCheckStatus === 'failed' ||
      isExpired)

  async function handleApply() {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/antisocial-check/apply', { method: 'POST' })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || '反社チェックの申し込みに失敗しました')
        return
      }

      if (!data?.checkoutUrl) {
        setError('決済URLの取得に失敗しました。再度お試しください')
        return
      }

      window.location.href = data.checkoutUrl as string
    } catch {
      setError('反社チェックの申し込みに失敗しました。再度お試しください')
    } finally {
      setLoading(false)
    }
  }

  if (!canApply) {
    return null
  }

  const blockLabel =
    antiSocialCheckStatus === 'failed' || isExpired
      ? '反社チェックを再申し込み'
      : '反社チェックを申し込む'

  const linkLabel =
    antiSocialCheckStatus === 'failed' || isExpired ? '更新する' : '申請する'

  if (variant === 'link') {
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          type="button"
          onClick={() => void handleApply()}
          disabled={loading}
          className={`text-xs font-medium hover:underline disabled:opacity-50 ${
            isExpired || antiSocialCheckStatus === 'failed'
              ? 'text-orange-600 hover:text-orange-700'
              : 'text-brand-primary hover:text-brand-primary-dark'
          }`}
        >
          {loading ? '処理中...' : linkLabel}
        </button>
        {error && <p className="max-w-[220px] text-right text-xs text-red-600">{error}</p>}
      </div>
    )
  }

  return (
    <div>
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      <button
        type="button"
        onClick={() => void handleApply()}
        disabled={loading}
        className="w-full rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:opacity-50"
      >
        {loading ? '処理中...' : blockLabel}
      </button>
    </div>
  )
}
