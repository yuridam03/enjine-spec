import Link from 'next/link'
import { FallbackImage } from '@/components/ui/FallbackImage'
import type { CompanyListItem } from '@/lib/public/company-list'
import { getSafeDisplayText, shouldRenderAntiSocialBadge } from '@/lib/render-guards'

const REFERRAL_BADGE_LABELS: Record<string, string> = {
  bronze: 'ブロンズ紹介者',
  silver: 'シルバー紹介者',
  gold: 'ゴールド紹介者'
}

interface CompanyListCardProps {
  company: CompanyListItem
}

export function CompanyListCard({ company }: CompanyListCardProps) {
  const name = getSafeDisplayText(company.name, '企業情報') ?? '企業情報'
  const address = getSafeDisplayText(company.address, '所在地は確認中です') ?? '所在地は確認中です'
  const specialties = getSafeDisplayText(company.specialties)
  const logoFallback = (
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-stone-100 text-lg font-bold text-stone-400">
      {name.charAt(0)}
    </div>
  )

  return (
    <Link
      href={`/companies/${company.id}`}
      className="block max-w-full overflow-hidden rounded-lg border border-stone-200 bg-white p-4 shadow-sm transition hover:shadow-md"
    >
      <div className="flex min-w-0 items-start gap-3">
        {company.logo_url ? (
          <FallbackImage
            src={company.logo_url}
            alt={`${name} ロゴ`}
            width={48}
            height={48}
            className="h-12 w-12 rounded-full object-cover"
            unoptimized
            fallback={logoFallback}
          />
        ) : (
          logoFallback
        )}
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-semibold text-stone-900">{name}</h3>
          <p className="break-words text-sm text-stone-500">{address}</p>
        </div>
        {company.average_rating > 0 && (
          <div className="flex shrink-0 items-center gap-1 text-sm">
            <span className="text-yellow-500">&#9733;</span>
            <span className="font-medium text-stone-700">{company.average_rating}</span>
          </div>
        )}
      </div>

      {specialties && <p className="mt-2 line-clamp-2 break-words text-sm text-stone-600">{specialties}</p>}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {company.identity_verification_status === 'verified' && (
          <span className="bg-brand-primary-light text-brand-primary inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium">
            本人確認済
          </span>
        )}
        {shouldRenderAntiSocialBadge(
          company.anti_social_check_status,
          company.anti_social_check_expires_at
        ) && (
          <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
            NO反社
          </span>
        )}
        {company.referral_badge && REFERRAL_BADGE_LABELS[company.referral_badge] && (
          <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
            {REFERRAL_BADGE_LABELS[company.referral_badge]}
          </span>
        )}
      </div>
    </Link>
  )
}
