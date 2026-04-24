'use client'

import Link from 'next/link'
import { Badge } from '@/components/ui/Badge'
import { FallbackImage } from '@/components/ui/FallbackImage'
import { MapPinIcon } from '@/components/ui/icons'
import { ReviewList } from '@/components/reviews/ReviewList'
import type { CompanyProfileResponse } from '@/lib/projects/search'
import { getSafeDisplayText, shouldRenderAntiSocialBadge } from '@/lib/render-guards'

interface CompanyProfileProps {
  company: CompanyProfileResponse
  /** default: 自社案件詳細向け。publicSeo: 未ログインSEO。postedBy: 他社案件の投稿企業欄 */
  variant?: 'default' | 'publicSeo' | 'postedBy'
}

function companyWebsiteHref(url: string | null): string | null {
  const t = url?.trim()
  if (!t) return null
  if (t.startsWith('http://') || t.startsWith('https://')) return t
  return `https://${t}`
}

export function CompanyProfile({ company, variant = 'default' }: CompanyProfileProps) {
  const name = getSafeDisplayText(company.name, '企業情報') ?? '企業情報'
  const address = getSafeDisplayText(company.address, '所在地は確認中です') ?? '所在地は確認中です'
  const strengths = getSafeDisplayText(company.strengths)
  const specialties = getSafeDisplayText(company.specialties)
  const serviceAreaLine = (company.serviceAreaLine ?? '').trim()
  const hpHref = companyWebsiteHref(company.websiteUrl)

  const logoFallback = (
    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-stone-100 text-sm font-bold text-stone-400">
      {name.charAt(0)}
    </div>
  )
  const photoFallback = <div className="h-20 w-20 rounded-md bg-stone-100" aria-hidden="true" />

  if (variant === 'postedBy') {
    const dash = '—'
    return (
      <div className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-3 text-lg font-semibold text-stone-900">投稿企業</h2>

        <div className="space-y-3 text-sm text-stone-700">
          <div>
            <p className="text-xs font-medium text-stone-500">会社名</p>
            <p className="mt-0.5 font-semibold text-stone-900">{name}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-stone-500">住所</p>
            <p className="mt-0.5 flex items-start gap-1">
              <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" />
              <span>{address}</span>
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-stone-500">対応業種</p>
            <p className="mt-0.5">{company.businessCategoriesLine.trim() || dash}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-stone-500">HP</p>
            <p className="mt-0.5">
              {hpHref ? (
                <a
                  href={hpHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-primary hover:underline"
                >
                  {company.websiteUrl?.trim() || hpHref}
                </a>
              ) : (
                dash
              )}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-stone-500">得意分野</p>
            <p className="mt-0.5">{specialties ?? dash}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-stone-500">強み・こだわり</p>
            <p className="mt-0.5">{strengths ?? dash}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-stone-500">対応エリア</p>
            <p className="mt-0.5">{serviceAreaLine || dash}</p>
          </div>
        </div>

        <div className="mt-4">
          <Link
            href={`/companies/${company.id}`}
            className="inline-flex rounded-lg border border-brand-primary px-4 py-2 text-sm font-medium text-brand-primary hover:bg-brand-primary-light"
          >
            会社情報
          </Link>
        </div>
      </div>
    )
  }

  const heading = '会社概要'

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="mb-3 text-lg font-semibold text-stone-900">{heading}</h2>

      <div className="flex items-start gap-3">
        {company.logoUrl && (
          <FallbackImage
            src={company.logoUrl}
            alt={`${name} ロゴ`}
            width={48}
            height={48}
            className="h-12 w-12 rounded-lg object-cover"
            unoptimized
            fallback={logoFallback}
          />
        )}
        {!company.logoUrl && logoFallback}
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-stone-900">{name}</h3>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-stone-600">
            <MapPinIcon className="h-4 w-4 shrink-0" />
            {address}
          </p>
        </div>
      </div>

      <div className="mt-3">
        <p className="text-xs font-medium text-stone-500">対応業種</p>
        <p className="mt-0.5 text-sm text-stone-700">{company.businessCategoriesLine}</p>
      </div>

      {/* Badges */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {company.identityVerificationStatus === 'verified' && (
          <Badge label="本人確認済" variant="success" />
        )}
        {shouldRenderAntiSocialBadge(
          company.antiSocialCheckStatus,
          company.antiSocialCheckExpiresAt
        ) && <Badge label="NO反社確認済" variant="success" />}
        {company.referralBadge && (
          <Badge label={`紹介バッジ: ${company.referralBadge}`} variant="warning" />
        )}
      </div>

      {/* Rating */}
      {company.averageRating > 0 && (
        <div className="mt-3 text-sm text-stone-700">
          ⭐ 平均評価: {company.averageRating.toFixed(1)}
        </div>
      )}

      {/* Strengths & Specialties */}
      {strengths && (
        <div className="mt-3">
          <p className="text-xs font-medium text-stone-500">強み・こだわり</p>
          <p className="mt-0.5 text-sm text-stone-700">{strengths}</p>
        </div>
      )}
      {specialties && (
        <div className="mt-2">
          <p className="text-xs font-medium text-stone-500">得意分野</p>
          <p className="mt-0.5 text-sm text-stone-700">{specialties}</p>
        </div>
      )}

      {/* Photos */}
      {company.photoUrls.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-xs font-medium text-stone-500">施工写真</p>
          <div className="flex gap-2 overflow-x-auto">
            {company.photoUrls.map((url, i) => (
              <FallbackImage
                key={i}
                src={url}
                alt={`${name} 施工写真 ${i + 1}`}
                width={80}
                height={80}
                className="h-20 w-20 shrink-0 rounded-md object-cover"
                unoptimized
                fallback={photoFallback}
              />
            ))}
          </div>
        </div>
      )}

      {/* Reviews */}
      {variant === 'default' && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-stone-500">レビュー</p>
          <ReviewList companyId={company.id} />
        </div>
      )}

      <div className="mt-4">
        <Link
          href={`/companies/${company.id}`}
          className="inline-flex rounded-lg border border-brand-primary px-4 py-2 text-sm font-medium text-brand-primary hover:bg-brand-primary-light"
        >
          もっと詳しく
        </Link>
      </div>
    </div>
  )
}
