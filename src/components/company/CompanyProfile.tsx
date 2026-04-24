'use client'

import Link from 'next/link'
import { StatusBadge } from './StatusBadge'
import { ReceivingInterestSelector } from './ReceivingInterestSelector'
import { IdentityVerificationSection } from './IdentityVerificationSection'
import { AntiSocialCheckSection } from './AntiSocialCheckSection'
import { ReferralSection } from './ReferralSection'
import { FallbackImage } from '@/components/ui/FallbackImage'
import {
  hasAnyStructuredAddress,
  hasAnyStructuredContact,
} from '@/lib/companies/contact-address'
import { groupBusinessCategoryLabels } from '@/lib/companies/business-categories'
import { formatCapitalAmountInManYen } from '@/lib/companies/capital'
import type { CompanyProfileRevisionSummary } from '@/lib/companies/profile-revisions'
import { getReceivingInterestLabel } from '@/lib/companies/receiving-interest'
import type { CompanyResponse } from '@/lib/companies/helpers'
import { getSafeDisplayText } from '@/lib/render-guards'
import type { VerificationStatus, UserRole } from '@/types/domain'

interface CompanyProfileProps {
  company: CompanyResponse
  userRole: string
  notice?: string
  profileRevisionSummary?: CompanyProfileRevisionSummary | null
}

function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return '設定日不明'

  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays < 0) return '設定済み'
  if (diffDays === 0) return '今日設定'
  if (diffDays === 1) return '1日前に設定'
  if (diffDays < 30) return `${diffDays}日前に設定`
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}ヶ月前に設定`
  return `${Math.floor(diffDays / 365)}年前に設定`
}

export function CompanyProfile({
  company,
  userRole,
  notice,
  profileRevisionSummary = null,
}: CompanyProfileProps) {
  const name = getSafeDisplayText(company.name, '企業情報') ?? '企業情報'
  const receivingInterestLabel = getReceivingInterestLabel(company.receivingInterest)
  const hasStructuredAddress = hasAnyStructuredAddress(company)
  const hasStructuredContact = hasAnyStructuredContact(company)
  const businessCategoryGroups = groupBusinessCategoryLabels(
    company.businessCategoryLargeCodes,
    company.businessCategorySmallCodes
  )
  const serviceAreaPrefectures = company.serviceAreaPrefectures ?? []
  const logoFallback = (
    <div className="flex h-24 w-24 items-center justify-center rounded-full bg-stone-200">
      <span className="text-2xl font-bold text-stone-500">{name.charAt(0)}</span>
    </div>
  )
  const photoFallback = <div className="absolute inset-0 bg-stone-100" aria-hidden="true" />

  return (
    <div className="space-y-6">
      {/* ステータスバッジ */}
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-xl font-bold text-stone-900">企業情報</h1>
        <StatusBadge status={company.status} />
      </div>

      {notice === 'profile_saved' && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4">
          <p className="text-sm font-medium text-green-800">企業情報を保存しました。</p>
        </div>
      )}

      {profileRevisionSummary && (
        <div
          className={`rounded-lg border p-4 text-sm ${
            profileRevisionSummary.status === 'rejected'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <p className="font-medium">
            {profileRevisionSummary.status === 'rejected'
              ? '差し戻しされた企業情報の変更内容を表示しています。'
              : '変更内容は現在審査中です。承認後に公開情報へ反映されます。'}
          </p>
          {profileRevisionSummary.status === 'rejected' ? (
            <p className="mt-1">
              内容を修正して再度保存すると、差し戻し中の申請を更新して再審査へ進めます。
            </p>
          ) : (
            <p className="mt-1">
              表示中の企業情報は、承認待ちの変更内容を上書きして表示しています。
            </p>
          )}
          {profileRevisionSummary.rejectionReason && (
            <p className="mt-2 whitespace-pre-wrap rounded-md bg-white/70 px-3 py-2 text-xs">
              差し戻し理由: {profileRevisionSummary.rejectionReason}
            </p>
          )}
        </div>
      )}

      {company.status === 'provisional' && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
          <p className="text-sm text-yellow-800">
            運営による審査中です。承認後に全機能が利用可能になります。
          </p>
        </div>
      )}

      {/* ロゴ */}
      <div className="flex justify-center">
        {company.logoUrl ? (
          <div className="relative h-24 w-24 overflow-hidden rounded-full">
            <FallbackImage
              src={company.logoUrl}
              alt={`${name}のロゴ`}
              fill
              className="object-cover"
              sizes="96px"
              fallback={logoFallback}
            />
          </div>
        ) : (
          logoFallback
        )}
      </div>

      {/* 基本情報 */}
      <div className="space-y-4">
        <InfoItem label="企業名" value={name} />
        {hasStructuredAddress ? (
          <>
            <OptionalInfoItem label="郵便番号" value={company.postalCode} />
            <OptionalInfoItem label="都道府県" value={company.prefecture} />
            <OptionalInfoItem label="市区町村" value={company.city} />
            <OptionalInfoItem label="番地" value={company.streetAddress} />
            <OptionalInfoItem label="建物名" value={company.building} />
          </>
        ) : (
          <InfoItem label="所在地" value={company.address} />
        )}
        {hasStructuredContact ? (
          <>
            <OptionalInfoItem label="電話番号" value={company.contactPhone} />
            <OptionalInfoItem label="メールアドレス" value={company.contactEmail} />
            <OptionalInfoItem label="担当者" value={company.contactPerson} />
            <OptionalInfoItem label="備考" value={company.contactNotes} />
          </>
        ) : (
          <InfoItem label="連絡先" value={company.contactInfo} />
        )}
        {company.constructionLicenseNumber && (
          <InfoItem label="建設業許可番号" value={company.constructionLicenseNumber} />
        )}
        <ExternalLinkInfoItem label="ホームページ" value={company.websiteUrl} />
        <ExternalLinkInfoItem label="Instagram" value={company.instagramUrl} />
        <ExternalLinkInfoItem label="X" value={company.xUrl} />
        <ExternalLinkInfoItem label="Facebook" value={company.facebookUrl} />
        {company.capitalAmount != null && (
          <InfoItem
            label="資本金"
            value={formatCapitalAmountInManYen(company.capitalAmount) ?? '未設定'}
          />
        )}
        {company.foundedYear != null && (
          <InfoItem label="設立年" value={`${company.foundedYear}年`} />
        )}
        {company.employeeCount != null && (
          <InfoItem label="従業員数" value={`${company.employeeCount}名`} />
        )}
        {company.specialties && <InfoItem label="得意分野" value={company.specialties} />}
        {company.strengths && <InfoItem label="強み・こだわり" value={company.strengths} />}
      </div>

      {serviceAreaPrefectures.length > 0 && (
        <ChipListInfoItem label="対応可能エリア" values={serviceAreaPrefectures} />
      )}

      {businessCategoryGroups.length > 0 && (
        <div className="space-y-3 rounded-lg border border-stone-200 bg-stone-50 p-4">
          <h2 className="text-sm font-medium text-stone-500">対応業種</h2>
          {businessCategoryGroups.map((group) => (
            <div key={group.code} className="space-y-2">
              <p className="text-sm font-semibold text-stone-900">{group.label}</p>
              {group.children.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {group.children.map((label) => (
                    <span
                      key={`${group.code}-${label}`}
                      className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-medium text-stone-700"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 受注意欲 */}
      {userRole === 'admin' ? (
        <ReceivingInterestSelector
          companyId={company.id}
          currentInterest={company.receivingInterest as 'urgent' | 'soon' | 'if_timing'}
          setAt={company.receivingInterestSetAt}
        />
      ) : (
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-4">
          <h2 className="mb-2 text-sm font-medium text-stone-500">受注意欲</h2>
          <p className="text-base font-semibold text-stone-900">
            {receivingInterestLabel ?? company.receivingInterest}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {formatRelativeDate(company.receivingInterestSetAt)}
          </p>
        </div>
      )}

      {/* 本人確認セクション */}
      <IdentityVerificationSection
        identityVerificationStatus={company.identityVerificationStatus as VerificationStatus}
        userRole={userRole as UserRole}
      />

      {/* 反社チェックセクション */}
      <AntiSocialCheckSection
        antiSocialCheckStatus={company.antiSocialCheckStatus as VerificationStatus}
        antiSocialCheckExpiresAt={company.antiSocialCheckExpiresAt}
        companyStatus={company.status}
        userRole={userRole as UserRole}
      />

      {/* 紹介セクション（admin のみ） */}
      <ReferralSection
        referralCode={company.referralCode}
        referralCount={company.referralCount}
        referralBadge={company.referralBadge}
        companyId={company.id}
        userRole={userRole}
      />

      {/* 施工実績ギャラリー */}
      {company.photoUrls.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-medium text-stone-500">施工実績</h2>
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

      {/* 自社求人管理リンク */}
      <div className="grid gap-3 pt-2">
        <Link
          href="/job-postings"
          className="border-brand-primary text-brand-primary hover:bg-brand-primary-light block w-full rounded-lg border px-4 py-3 text-center text-base font-medium"
        >
          自社求人を管理
        </Link>
        <Link
          href="/jobs"
          className="block w-full rounded-lg border border-stone-300 px-4 py-3 text-center text-base font-medium text-stone-700 hover:bg-stone-50"
        >
          公開求人を見る
        </Link>
      </div>

      {/* 編集ボタン（admin のみ） */}
      {userRole === 'admin' && (
        <div className="pt-2">
          <Link
            href="/company/edit"
            className="bg-brand-primary hover:bg-brand-primary-hover block w-full rounded-lg px-4 py-3 text-center text-base font-medium text-white"
          >
            企業情報を編集
          </Link>
        </div>
      )}
    </div>
  )
}

function InfoItem({ label, value }: { label: string; value: string }) {
  const safeValue = getSafeDisplayText(value, '未設定') ?? '未設定'

  return (
    <div>
      <dt className="text-sm font-medium text-stone-500">{label}</dt>
      <dd className="mt-1 text-base whitespace-pre-wrap text-stone-900">{safeValue}</dd>
    </div>
  )
}

function OptionalInfoItem({
  label,
  value,
}: {
  label: string
  value: string | null | undefined
}) {
  const safeValue = getSafeDisplayText(value, null)
  if (!safeValue) return null

  return <InfoItem label={label} value={safeValue} />
}

function ExternalLinkInfoItem({
  label,
  value,
}: {
  label: string
  value: string | null | undefined
}) {
  const safeValue = getSafeDisplayText(value, null)
  if (!safeValue) return null

  return (
    <div>
      <dt className="text-sm font-medium text-stone-500">{label}</dt>
      <dd className="mt-1 text-base text-stone-900">
        <a
          href={safeValue}
          target="_blank"
          rel="noreferrer"
          className="text-brand-primary hover:underline"
        >
          {safeValue}
        </a>
      </dd>
    </div>
  )
}

function ChipListInfoItem({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) return null

  return (
    <div className="space-y-2">
      <dt className="text-sm font-medium text-stone-500">{label}</dt>
      <dd className="flex flex-wrap gap-2">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700"
          >
            {value}
          </span>
        ))}
      </dd>
    </div>
  )
}
