'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ApplicationStatusBadge } from './ApplicationStatusBadge'
import { groupBusinessCategoryLabels } from '@/lib/companies/business-categories'
import { formatBusinessCategoriesForCompany } from '@/lib/projects/detail-display'
import { formatCapitalAmountInManYen } from '@/lib/companies/capital'
import type { ApplicationListItem } from '@/lib/applications/helpers'

interface ApplicationCardProps {
  application: ApplicationListItem
  onApprove: (id: string) => void
  onReject: (id: string) => void
  isLoading: boolean
}

function externalUrl(href: string) {
  if (!href) return '#'
  if (href.startsWith('http://') || href.startsWith('https://')) return href
  return `https://${href}`
}

export function ApplicationCard({
  application,
  onApprove,
  onReject,
  isLoading,
}: ApplicationCardProps) {
  const { applicantCompany, assignedUsers } = application
  const businessCategoryGroups = groupBusinessCategoryLabels(
    applicantCompany.businessCategoryLargeCodes,
    applicantCompany.businessCategorySmallCodes
  )
  const categoriesLine = formatBusinessCategoriesForCompany(
    applicantCompany.businessCategoryLargeCodes,
    applicantCompany.businessCategorySmallCodes
  )
  const capitalText = formatCapitalAmountInManYen(applicantCompany.capitalAmount ?? null)

  return (
    <div className="space-y-3 rounded-lg border border-stone-200 bg-white p-4">
      {application.message && (
        <div>
          <p className="text-xs font-medium text-stone-500">応募メッセージ</p>
          <p className="mt-0.5 whitespace-pre-wrap text-sm text-stone-800">{application.message}</p>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          {applicantCompany.logoUrl && (
            <Image
              src={applicantCompany.logoUrl}
              alt={applicantCompany.name}
              width={32}
              height={32}
              className="h-8 w-8 flex-shrink-0 rounded-full object-cover"
              unoptimized
            />
          )}
          <h3 className="min-w-0 break-words text-base font-semibold text-stone-900">
            {applicantCompany.name}
          </h3>
        </div>
        <div className="shrink-0 self-start">
          <ApplicationStatusBadge status={application.status} />
        </div>
      </div>

      <div className="space-y-1 text-sm text-stone-600">
        <p className="break-words">{applicantCompany.address}</p>
      </div>

      <p className="text-xs text-stone-400">
        応募日: {new Date(application.createdAt).toLocaleDateString('ja-JP')}
      </p>

      <div className="flex flex-wrap gap-1.5">
        {applicantCompany.identityVerificationStatus === 'verified' && (
          <span className="inline-flex items-center rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-xs text-green-700">
            本人確認済
          </span>
        )}
        {applicantCompany.antiSocialCheckStatus === 'verified' && (
          <span className="inline-flex items-center rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-xs text-green-700">
            NO反社
          </span>
        )}
        {applicantCompany.referralBadge && (
          <span className="inline-flex items-center rounded-full border border-yellow-200 bg-yellow-50 px-2 py-0.5 text-xs text-yellow-700">
            紹介: {applicantCompany.referralBadge}
          </span>
        )}
      </div>

      {applicantCompany.averageRating > 0 && (
        <p className="text-sm text-stone-800">
          レビュー ★ {applicantCompany.averageRating.toFixed(1)} / 5.0
        </p>
      )}

      {applicantCompany.websiteUrl && (
        <p className="text-sm">
          <a
            href={externalUrl(applicantCompany.websiteUrl)}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-brand-primary hover:underline"
          >
            ホームページ
          </a>
        </p>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {applicantCompany.instagramUrl && (
          <a
            href={externalUrl(applicantCompany.instagramUrl)}
            target="_blank"
            rel="noreferrer"
            className="text-brand-primary hover:underline"
          >
            Instagram
          </a>
        )}
        {applicantCompany.facebookUrl && (
          <a
            href={externalUrl(applicantCompany.facebookUrl)}
            target="_blank"
            rel="noreferrer"
            className="text-brand-primary hover:underline"
          >
            Facebook
          </a>
        )}
      </div>

      {capitalText && <p className="text-sm text-stone-700">資本金: {capitalText}</p>}

      {applicantCompany.strengths && (
        <div>
          <p className="text-xs font-medium text-stone-500">強み・こだわり</p>
          <p className="mt-0.5 whitespace-pre-wrap text-sm text-stone-800">{applicantCompany.strengths}</p>
        </div>
      )}

      {applicantCompany.specialties && (
        <div>
          <p className="text-xs font-medium text-stone-500">得意分野</p>
          <p className="mt-0.5 break-words text-sm text-stone-800">{applicantCompany.specialties}</p>
        </div>
      )}

      <div>
        <p className="text-xs font-medium text-stone-500">対応業種</p>
        {businessCategoryGroups.length > 0 ? (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {businessCategoryGroups.flatMap((group) =>
              group.children.map((label) => (
                <span
                  key={`${group.code}-${label}`}
                  className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-xs text-stone-700"
                >
                  {label}
                </span>
              ))
            )}
          </div>
        ) : (
          <p className="mt-0.5 text-sm text-stone-600">{categoriesLine}</p>
        )}
      </div>

      <Link
        href={`/companies/${applicantCompany.id}`}
        className="inline-flex min-h-11 items-center rounded-lg border border-brand-primary px-4 py-2 text-sm font-medium text-brand-primary hover:bg-brand-primary-light"
      >
        会社詳細を見る
      </Link>

      {assignedUsers.length > 0 && (
        <div className="space-y-1 border-t border-stone-100 pt-3">
          <p className="text-xs font-medium text-stone-500">対応ユーザー</p>
          <div className="flex flex-wrap gap-2">
            {assignedUsers.map((user) => (
              <div
                key={user.id}
                className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5 rounded-md bg-stone-50 px-2 py-1 text-sm"
              >
                {user.avatarUrl && (
                  <Image
                    src={user.avatarUrl}
                    alt={user.displayName}
                    width={20}
                    height={20}
                    className="h-5 w-5 rounded-full object-cover"
                    unoptimized
                  />
                )}
                <span className="min-w-0 break-words text-stone-900">{user.displayName}</span>
                {user.jobCategory && (
                  <span className="min-w-0 break-words text-stone-500">({user.jobCategory})</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {application.status === 'approved' && (
        <Link
          href={`/purchase-orders/new?applicationId=${application.id}`}
          className="inline-flex min-h-11 items-center text-sm font-medium text-brand-primary hover:underline"
        >
          発注書を作成する
        </Link>
      )}

      {application.status === 'pending' && (
        <div className="flex flex-col gap-2 border-t border-stone-100 pt-3 sm:flex-row">
          <button
            type="button"
            onClick={() => onApprove(application.id)}
            disabled={isLoading}
            className="min-h-11 flex-1 rounded-lg bg-brand-primary px-3 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
          >
            承認
          </button>
          <button
            type="button"
            onClick={() => onReject(application.id)}
            disabled={isLoading}
            className="min-h-11 flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            見送り
          </button>
        </div>
      )}
    </div>
  )
}
