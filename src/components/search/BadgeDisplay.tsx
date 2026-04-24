'use client'

import type { UnifiedBadgeInfo } from '@/types/domain'
import { BADGE_CONFIGS, BADGE_DISPLAY_ORDER } from '@/lib/badges/config'
import { BadgeCheckIcon } from '@/components/badges/BadgeCheckIcon'
import { isBadgeExpired, isBadgeInGracePeriod } from '@/lib/badges/helpers'

// ── Legacy props (backwards compatible) ────────────────────────────────

interface LegacyBadgeDisplayProps {
  identityVerificationStatus: string
  antiSocialCheckStatus: string
  antiSocialCheckExpiresAt?: string | null
  referralBadge: string | null
  badges?: undefined
}

// ── New unified props ──────────────────────────────────────────────────

interface UnifiedBadgeDisplayProps {
  badges: UnifiedBadgeInfo[]
  referralBadge?: string | null
  size?: 'sm' | 'md'
}

type BadgeDisplayProps = LegacyBadgeDisplayProps | UnifiedBadgeDisplayProps

// ── Referral badge config ──────────────────────────────────────────────

const REFERRAL_BADGE_LABELS: Record<string, string> = {
  bronze: '紹介ブロンズ',
  silver: '紹介シルバー',
  gold: '紹介ゴールド',
}

const REFERRAL_BADGE_CLASSES: Record<string, string> = {
  gold: 'bg-brand-secondary-light text-brand-secondary-text',
  silver: 'bg-stone-200 text-stone-700',
  bronze: 'bg-amber-50 text-amber-700',
}

// ── Legacy → Unified conversion ────────────────────────────────────────

function legacyToUnified(props: LegacyBadgeDisplayProps): UnifiedBadgeInfo[] {
  const result: UnifiedBadgeInfo[] = []

  // Identity
  const identityStatus = props.identityVerificationStatus === 'verified' ? 'verified' : 'none'
  result.push({
    badgeType: 'identity',
    status: identityStatus as UnifiedBadgeInfo['status'],
    verifiedAt: null,
    expiresAt: null,
    isExpired: false,
    isGracePeriod: false,
  })

  // Antisocial
  const antisocialStatus = props.antiSocialCheckStatus === 'verified' ? 'verified' : 'none'
  const expiresAt = props.antiSocialCheckExpiresAt ?? null
  const expiresAtDate = expiresAt ? new Date(expiresAt) : null
  result.push({
    badgeType: 'antisocial',
    status: antisocialStatus as UnifiedBadgeInfo['status'],
    verifiedAt: null,
    expiresAt,
    isExpired: isBadgeExpired(expiresAtDate),
    isGracePeriod: isBadgeInGracePeriod(expiresAtDate),
  })

  return result
}

// ── Visibility check ───────────────────────────────────────────────────

function isBadgeVisible(badge: UnifiedBadgeInfo): boolean {
  // Verified and not expired → visible
  if (badge.status === 'verified' && !badge.isExpired) return true
  // Verified but expired within grace period → visible (greyed out)
  if (badge.status === 'verified' && badge.isExpired && badge.isGracePeriod) return true
  // Cron-set 'expired' within grace period → visible (greyed out)
  if (badge.status === 'expired' && badge.isGracePeriod) return true
  return false
}

// ── Component ──────────────────────────────────────────────────────────

export function BadgeDisplay(props: BadgeDisplayProps) {
  const badges = props.badges ? props.badges : legacyToUnified(props as LegacyBadgeDisplayProps)
  const referralBadge = 'referralBadge' in props ? props.referralBadge : null

  // Sort by display order and filter visible
  const sortedBadges = BADGE_DISPLAY_ORDER
    .map(type => badges.find(b => b.badgeType === type))
    .filter((b): b is UnifiedBadgeInfo => b !== undefined && isBadgeVisible(b))

  const hasReferral = referralBadge && REFERRAL_BADGE_LABELS[referralBadge]

  if (sortedBadges.length === 0 && !hasReferral) return null

  return (
    <div className="flex flex-wrap gap-1.5">
      {sortedBadges.map(badge => {
        const config = BADGE_CONFIGS[badge.badgeType]
        const isExpired = badge.status === 'expired' || badge.isExpired
        const colors = isExpired ? config.expiredColors : config.colors
        return (
          <span
            key={badge.badgeType}
            style={{
              backgroundColor: colors.bg,
              borderColor: colors.border,
              color: colors.text,
            }}
            className="inline-flex items-center gap-1 rounded-[20px] border px-3 py-[5px] text-[11px] font-medium leading-none"
          >
            <BadgeCheckIcon
              color={isExpired ? config.expiredColors.icon : config.colors.icon}
              expired={isExpired}
            />
            {config.label}
          </span>
        )
      })}
      {hasReferral && (
        <span
          key="referral"
          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${REFERRAL_BADGE_CLASSES[referralBadge] ?? 'bg-amber-50 text-amber-700'}`}
        >
          {REFERRAL_BADGE_LABELS[referralBadge]}
        </span>
      )}
    </div>
  )
}
