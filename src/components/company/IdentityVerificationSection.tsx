'use client'

import { useState } from 'react'

import type { VerificationStatus, UserRole } from '@/types/domain'

interface IdentityVerificationSectionProps {
  identityVerificationStatus: VerificationStatus
  userRole: UserRole
}

const STATUS_CONFIG: Record<string, {
  label: string
  description: string
  badgeClass: string
}> = {
  none: {
    label: '未実施',
    description: '本人確認を行うと認証済みバッジが表示され、信頼性を証明できます。',
    badgeClass: 'bg-stone-100 text-stone-600',
  },
  pending: {
    label: '審査中',
    description: '本人確認書類を審査中です。結果は通知でお知らせします。',
    badgeClass: 'bg-yellow-100 text-yellow-700',
  },
  verified: {
    label: '認証済み',
    description: '本人確認が完了しています。認証済みバッジがプロフィールに表示されています。',
    badgeClass: 'bg-green-100 text-green-700',
  },
  failed: {
    label: '失敗',
    description: '本人確認に失敗しました。再度お試しいただけます。',
    badgeClass: 'bg-red-100 text-red-700',
  },
}

export function IdentityVerificationSection({
  identityVerificationStatus,
  userRole,
}: IdentityVerificationSectionProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const config = STATUS_CONFIG[identityVerificationStatus] ?? STATUS_CONFIG.none

  const canStartVerification =
    userRole === 'admin' &&
    (identityVerificationStatus === 'none' || identityVerificationStatus === 'failed')

  async function handleStartVerification() {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/identity/create-session', { method: 'POST' })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || '本人確認の開始に失敗しました')
        return
      }

      if (!data?.url) {
        setError('本人確認URLの取得に失敗しました。再度お試しください')
        return
      }

      // Stripe hosted UI へリダイレクト
      window.location.href = data.url
    } catch {
      setError('本人確認の開始に失敗しました。再度お試しください')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-medium text-stone-500">本人確認（Stripe Identity）</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${config.badgeClass}`}>
          {config.label}
        </span>
      </div>
      <p className="text-sm text-stone-600 mb-3">{config.description}</p>

      {error && (
        <p className="text-sm text-red-600 mb-3">{error}</p>
      )}

      {canStartVerification && (
        <button
          onClick={handleStartVerification}
          disabled={loading}
          className="w-full rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:opacity-50"
        >
          {loading ? '処理中...' : identityVerificationStatus === 'failed' ? '本人確認を再試行' : '本人確認を開始'}
        </button>
      )}

      {userRole !== 'admin' && identityVerificationStatus === 'none' && (
        <p className="text-xs text-stone-400">
          本人確認は企業の管理者のみ実施できます。
        </p>
      )}
    </div>
  )
}
