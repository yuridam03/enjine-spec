'use client'

import type { UnifiedBadgeInfo, NewBadgeType } from '@/types/domain'
import { BADGE_CONFIGS, BADGE_DISPLAY_ORDER } from '@/lib/badges/config'
import { BadgeCheckIcon } from '@/components/badges/BadgeCheckIcon'

const NEW_BADGE_TYPES: NewBadgeType[] = ['corporate', 'construction_license', 'insurance', 'ccus', 'greensite']

interface CompanyBadgeSectionProps {
  companyId: string
  badges: UnifiedBadgeInfo[]
  isOwner: boolean
}

function getStatusLabel(badge: UnifiedBadgeInfo): { text: string; className: string } {
  if (badge.status === 'expired') {
    return { text: '期限切れ', className: 'text-orange-600' }
  }
  if (badge.status === 'verified' && badge.isExpired) {
    return { text: '期限切れ', className: 'text-orange-600' }
  }
  if (badge.status === 'verified') {
    return { text: '取得済み', className: 'text-green-700' }
  }
  if (badge.status === 'pending') {
    return { text: '審査中', className: 'text-yellow-600' }
  }
  return { text: '未取得', className: 'text-gray-400' }
}

export function CompanyBadgeSection({ companyId: _companyId, badges, isOwner }: CompanyBadgeSectionProps) {
  const badgeMap = new Map(badges.map(b => [b.badgeType, b]))

  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold text-gray-700">認証バッジ</h3>
      <div className="space-y-2">
        {BADGE_DISPLAY_ORDER.map(type => {
          const badge = badgeMap.get(type)
          const config = BADGE_CONFIGS[type]
          const status = badge ?? {
            badgeType: type,
            status: 'none' as const,
            verifiedAt: null,
            expiresAt: null,
            isExpired: false,
            isGracePeriod: false,
          }
          const isVerified = status.status === 'verified' && !status.isExpired
          const isExpired = status.status === 'expired' || (status.status === 'verified' && status.isExpired)
          const colors = isVerified ? config.colors : config.expiredColors
          const statusLabel = getStatusLabel(status)

          return (
            <div key={type} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  style={{
                    backgroundColor: isVerified ? colors.bg : status.status === 'verified' ? config.expiredColors.bg : '#f9fafb',
                    borderColor: isVerified ? colors.border : status.status === 'verified' ? config.expiredColors.border : '#e5e7eb',
                    color: isVerified ? colors.text : status.status === 'verified' ? config.expiredColors.text : '#9ca3af',
                  }}
                  className="inline-flex items-center gap-1 rounded-[20px] border px-3 py-[5px] text-[11px] font-medium leading-none"
                >
                  <BadgeCheckIcon
                    color={isVerified ? config.colors.icon : isExpired ? config.expiredColors.icon : '#d1d5db'}
                    expired={isExpired}
                  />
                  {config.label}
                </span>
                <span className={`text-xs ${statusLabel.className}`}>
                  {statusLabel.text}
                </span>
              </div>
              <div>
                {isOwner && NEW_BADGE_TYPES.includes(type as NewBadgeType) && (status.status === 'none') && (
                  <a
                    href={`/company/badges/${type}/apply`}
                    className="text-xs text-brand-primary hover:underline"
                  >
                    申請する
                  </a>
                )}
                {isOwner && NEW_BADGE_TYPES.includes(type as NewBadgeType) && isExpired && !status.isGracePeriod && (
                  <a
                    href={`/company/badges/${type}/apply`}
                    className="text-xs text-orange-600 hover:underline"
                  >
                    更新する
                  </a>
                )}
                {isOwner && NEW_BADGE_TYPES.includes(type as NewBadgeType) && isExpired && status.isGracePeriod && (
                  <a
                    href={`/company/badges/${type}/apply`}
                    className="text-xs text-orange-600 hover:underline"
                  >
                    更新する（猶予期間中）
                  </a>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
