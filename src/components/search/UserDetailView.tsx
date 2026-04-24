'use client'

import Image from 'next/image'
import Link from 'next/link'
import { BadgeDisplay } from './BadgeDisplay'
import { StarIcon } from '@/components/ui/icons'
import { FallbackImage } from '@/components/ui/FallbackImage'
import { formatCapitalAmountInManYen } from '@/lib/companies/capital'
import { getSafeDisplayText } from '@/lib/render-guards'
import type { UserDetailResponse } from '@/lib/search/helpers'

interface UserDetailViewProps {
  data: UserDetailResponse
}

function ExternalLinkRow({ label, href }: { label: string; href: string }) {
  const safe = getSafeDisplayText(href, null)
  if (!safe) return null
  return (
    <div>
      <p className="text-xs font-medium text-stone-500">{label}</p>
      <p className="mt-1 text-sm">
        <a
          href={safe}
          target="_blank"
          rel="noreferrer"
          className="text-brand-primary hover:underline break-all"
        >
          {safe}
        </a>
      </p>
    </div>
  )
}

export function UserDetailView({ data }: UserDetailViewProps) {
  const { company } = data
  const name = getSafeDisplayText(company.name, '企業情報') ?? '企業情報'
  const capitalLabel = formatCapitalAmountInManYen(company.capitalAmount)
  const notes = getSafeDisplayText(company.contactNotes, null)
  const photoFallback = <div className="absolute inset-0 bg-stone-100" aria-hidden="true" />

  return (
    <div className="space-y-6">
      <Link
        href="/search"
        className="inline-flex items-center text-sm text-brand-primary hover:text-brand-primary"
      >
        ← 検索結果に戻る
      </Link>

      <div className="rounded-lg border border-stone-200 bg-white p-4 space-y-4">
        <div className="flex items-start gap-3">
          {company.logoUrl ? (
            <Image
              src={company.logoUrl}
              alt=""
              width={48}
              height={48}
              className="h-12 w-12 shrink-0 rounded-md object-cover"
              unoptimized
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-stone-100 text-lg font-semibold text-stone-400">
              {name.charAt(0)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-lg font-bold text-stone-900">{name}</h1>
            <p className="mt-0.5 text-sm text-stone-500">{company.address}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {company.averageRating > 0 && (
                <span className="text-sm text-amber-500">
                  <StarIcon filled className="w-4 h-4 inline" />
                  {company.averageRating.toFixed(1)}
                </span>
              )}
              <BadgeDisplay
                identityVerificationStatus={company.identityVerificationStatus}
                antiSocialCheckStatus={company.antiSocialCheckStatus}
                antiSocialCheckExpiresAt={company.antiSocialCheckExpiresAt}
                referralBadge={company.referralBadge}
              />
            </div>
          </div>
        </div>

        {(company.strengths || company.specialties) && (
          <p className="text-sm text-stone-600">
            {[company.strengths, company.specialties].filter(Boolean).join(' / ')}
          </p>
        )}

        {capitalLabel && (
          <div>
            <p className="text-xs font-medium text-stone-500">資本金</p>
            <p className="mt-1 text-base text-stone-900">{capitalLabel}</p>
          </div>
        )}

        {notes && (
          <div>
            <p className="text-xs font-medium text-stone-500">備考</p>
            <p className="mt-1 text-sm text-stone-800 whitespace-pre-wrap">{notes}</p>
          </div>
        )}

        {(company.websiteUrl ||
          company.instagramUrl ||
          company.xUrl ||
          company.facebookUrl) && (
          <div className="space-y-3 border-t border-stone-100 pt-4">
            <ExternalLinkRow label="ホームページ" href={company.websiteUrl ?? ''} />
            <ExternalLinkRow label="Instagram" href={company.instagramUrl ?? ''} />
            <ExternalLinkRow label="X" href={company.xUrl ?? ''} />
            <ExternalLinkRow label="Facebook" href={company.facebookUrl ?? ''} />
          </div>
        )}
      </div>

      {company.photoUrls.length > 0 && (
        <div className="rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="mb-3 text-base font-semibold text-stone-900">施工実績</h2>
          <div className="grid grid-cols-3 gap-2">
            {company.photoUrls.map((url, index) => (
              <div key={url} className="relative aspect-square overflow-hidden rounded-lg">
                <FallbackImage
                  src={url}
                  alt={`施工実績画像 ${index + 1}`}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 33vw, 200px"
                  fallback={photoFallback}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
