'use client'

import type { VerificationStatus, UserRole } from '@/types/domain'
import { AntiSocialCheckApplyButton } from '@/components/company/AntiSocialCheckApplyButton'

interface AntiSocialCheckSectionProps {
  antiSocialCheckStatus: VerificationStatus
  antiSocialCheckExpiresAt: string | null
  companyStatus: string
  userRole: UserRole
}

const STATUS_CONFIG: Record<string, {
  label: string
  description: string
  badgeClass: string
}> = {
  none: {
    label: '未実施',
    description: '反社チェックを行うと「NO反社」バッジが表示され、取引先からの信頼性を高められます。',
    badgeClass: 'bg-stone-100 text-stone-600',
  },
  pending: {
    label: '審査中',
    description: '反社チェックを審査中です。結果は通知でお知らせします。',
    badgeClass: 'bg-yellow-100 text-yellow-700',
  },
  verified: {
    label: '認証済み',
    description: '反社チェックが完了しています。「NO反社」バッジがプロフィールに表示されています。',
    badgeClass: 'bg-brand-primary-light text-brand-primary',
  },
  failed: {
    label: '不合格',
    description: '反社チェックの審査が通りませんでした。再度お申し込みいただけます。',
    badgeClass: 'bg-red-100 text-red-700',
  },
}

export function AntiSocialCheckSection({
  antiSocialCheckStatus,
  antiSocialCheckExpiresAt,
  companyStatus,
  userRole,
}: AntiSocialCheckSectionProps) {
  const isExpired = antiSocialCheckStatus === 'verified' && antiSocialCheckExpiresAt
    ? new Date(antiSocialCheckExpiresAt) < new Date()
    : false

  const config = isExpired
    ? { label: '期限切れ', description: '反社チェックの有効期限が切れています。再度お申し込みください。', badgeClass: 'bg-orange-100 text-orange-700' }
    : STATUS_CONFIG[antiSocialCheckStatus] ?? STATUS_CONFIG.none

  const canApply =
    userRole === 'admin' &&
    companyStatus === 'active' &&
    (antiSocialCheckStatus === 'none' || antiSocialCheckStatus === 'failed' || isExpired)

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-medium text-stone-500">反社チェック</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${config.badgeClass}`}>
          {config.label}
        </span>
      </div>
      <p className="text-sm text-stone-600 mb-3">{config.description}</p>

      {antiSocialCheckStatus === 'verified' && antiSocialCheckExpiresAt && (
        <p className="text-xs text-stone-500 mb-3">
          有効期限: {new Date(antiSocialCheckExpiresAt).toLocaleDateString('ja-JP')}
        </p>
      )}

      {canApply && (
        <AntiSocialCheckApplyButton
          variant="block"
          companyStatus={companyStatus}
          userRole={userRole}
          antiSocialCheckStatus={antiSocialCheckStatus}
          antiSocialCheckExpiresAt={antiSocialCheckExpiresAt}
        />
      )}

      {userRole !== 'admin' && antiSocialCheckStatus === 'none' && (
        <p className="text-xs text-stone-400">
          反社チェックは企業の管理者のみ申し込みできます。
        </p>
      )}
    </div>
  )
}
