'use client'

import Link from 'next/link'
import type { UserRole } from '@/types/domain'

interface ReferralSectionProps {
  referralCode: string
  referralCount: number
  referralBadge: string | null
  companyId: string
  userRole: UserRole | string
}

const BADGE_LABELS: Record<string, { label: string; className: string }> = {
  bronze: {
    label: 'ブロンズ',
    className: 'bg-amber-100 text-amber-800',
  },
  silver: {
    label: 'シルバー',
    className: 'bg-stone-100 text-stone-700',
  },
  gold: {
    label: 'ゴールド',
    className: 'bg-yellow-100 text-yellow-800',
  },
}

export function ReferralSection({
  referralCode,
  referralCount,
  referralBadge,
  userRole,
}: ReferralSectionProps) {
  if (userRole !== 'admin') return null

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || (typeof window !== 'undefined' ? window.location.origin : '')
  const shareText = `建設業マッチング「エンジン」に登録しませんか？\n${appUrl}/auth/register?ref=${referralCode}`
  const lineShareUrl = `https://line.me/R/share?text=${encodeURIComponent(shareText)}`

  const handleLineShare = () => {
    window.open(lineShareUrl, '_blank', 'noopener,noreferrer')
  }

  const badge = referralBadge ? BADGE_LABELS[referralBadge] : null

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <h3 className="mb-3 font-serif text-sm font-semibold text-stone-900">紹介コード</h3>

      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-xs text-stone-500">コード</label>
          <input
            type="text"
            readOnly
            value={referralCode}
            className="w-full rounded-md border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-mono"
          />
        </div>

        <button
          type="button"
          onClick={handleLineShare}
          className="flex w-full items-center justify-center gap-2 rounded-md px-4 py-3 text-base font-semibold text-white transition-colors hover:opacity-90"
          style={{ backgroundColor: '#06C755' }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="h-5 w-5"
          >
            <path d="M12 2C6.48 2 2 5.82 2 10.5c0 4.21 3.74 7.74 8.79 8.4.34.07.8.22.92.51.1.26.07.67.03.93l-.15.89c-.04.26-.2 1.01.89.55s5.91-3.47 8.07-5.94C22.42 13.65 22 12.13 22 10.5 22 5.82 17.52 2 12 2z" />
          </svg>
          LINEで紹介する
        </button>

        <div className="flex items-center justify-between rounded-md bg-stone-50 px-3 py-2">
          <div>
            <span className="text-sm text-stone-500">紹介実績</span>
            <span className="ml-2 text-lg font-bold text-stone-900">
              {referralCount}
            </span>
            <span className="text-sm text-stone-500">件</span>
          </div>
          {badge && (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}
            >
              {badge.label}
            </span>
          )}
        </div>

        <Link
          href="/company/referrals"
          className="block text-center text-sm text-brand-primary hover:text-brand-primary hover:underline"
        >
          紹介一覧を見る
        </Link>
      </div>
    </div>
  )
}
