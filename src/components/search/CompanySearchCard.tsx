'use client'

import Image from 'next/image'
import { BadgeDisplay } from './BadgeDisplay'
import { UserSummaryItem } from './UserSummaryItem'
import { StarIcon } from '@/components/ui/icons'
import { RECEIVING_INTEREST_LABELS } from '@/lib/companies/receiving-interest'
import type { CompanySearchResult } from '@/lib/search/helpers'

const RECEIVING_INTEREST_STYLES: Record<string, string> = {
  urgent: 'bg-red-50 text-red-700 ring-red-100',
  soon: 'bg-orange-50 text-orange-700 ring-orange-100',
  if_timing: 'bg-stone-100 text-stone-700 ring-stone-200',
}

interface CompanySearchCardProps {
  company: CompanySearchResult
}

export function CompanySearchCard({ company }: CompanySearchCardProps) {
  const interestLabel = RECEIVING_INTEREST_LABELS[company.receivingInterest as keyof typeof RECEIVING_INTEREST_LABELS]
  const interestClassName = RECEIVING_INTEREST_STYLES[company.receivingInterest]

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex items-start gap-3">
        {company.logoUrl ? (
          <Image
            src={company.logoUrl}
            alt=""
            width={40}
            height={40}
            className="h-10 w-10 shrink-0 rounded-md object-cover"
            unoptimized
          />
        ) : (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-stone-100 text-sm text-stone-400">
            {company.name.charAt(0)}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-semibold text-stone-900 line-clamp-1">
              {company.name}
            </h3>
            {company.averageRating > 0 && (
              <span className="shrink-0 text-sm text-amber-500">
                <StarIcon filled className="w-4 h-4 inline" />{company.averageRating.toFixed(1)}
              </span>
            )}
          </div>

          <p className="mt-0.5 text-sm text-stone-500 truncate">{company.address}</p>

          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {interestLabel && interestClassName && (
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${interestClassName}`}>
                {interestLabel}
              </span>
            )}
            <BadgeDisplay
              identityVerificationStatus={company.identityVerificationStatus}
              antiSocialCheckStatus={company.antiSocialCheckStatus}
              antiSocialCheckExpiresAt={company.antiSocialCheckExpiresAt}
              referralBadge={company.referralBadge}
            />
          </div>

          {(company.strengths || company.specialties) && (
            <p className="mt-1.5 text-xs text-stone-500 line-clamp-2">
              {[company.strengths, company.specialties].filter(Boolean).join(' / ')}
            </p>
          )}
        </div>
      </div>

      {company.users.length > 0 && (
        <div className="mt-3 border-t border-stone-100 pt-2">
          <p className="text-xs font-medium text-stone-500 mb-1">
            所属メンバー（{company.users.length}名）
          </p>
          <div className="space-y-0.5">
            {company.users.map((user) => (
              <UserSummaryItem key={user.id} user={user} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
