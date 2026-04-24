'use client'

import Image from 'next/image'
import { Badge } from '@/components/ui/Badge'
import { FallbackImage } from '@/components/ui/FallbackImage'
import type { ProjectAttachment } from '@/lib/projects/attachments'
import {
  formatConstructionNewOrRenovation,
  formatConstructionPrivateOrPublic,
  formatDisplayDate,
  formatProjectJobCategoriesLine,
  formatWorkPeriodLine,
} from '@/lib/projects/detail-display'
import {
  filterSafeDisplayValues,
  getSafeDisplayText,
} from '@/lib/render-guards'

export interface ProjectCaseDetailModel {
  title: string
  description: string
  companyName: string | null
  companyLogoUrl: string | null
  createdAt: string
  recruitmentDeadline: string | null
  requiredJobCategories: string[]
  requiredHeadcount: number
  location: string
  startDate: string
  endDate: string
  buildingType: string | null
  constructionScopeNewOrRenovation: string | null
  constructionScopePrivateOrPublic: string | null
  paymentSchedule: string | null
  compensation: string
  requiredQualifications: string[]
  requiredExperienceYears: number | null
  attachments: ProjectAttachment[]
  jobCategoriesAsBadges?: boolean
  /** 自社管理ビュー用（任意） */
  updatedAt?: string | null
}

function InfoItem({ label, value }: { label: string; value: string }) {
  const safe = getSafeDisplayText(value, '未設定') ?? '未設定'
  return (
    <div>
      <dt className="text-sm font-medium text-stone-500">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap text-base text-stone-900">{safe}</dd>
    </div>
  )
}

function AttachmentBlock({ attachments }: { attachments: ProjectAttachment[] }) {
  const images = attachments.filter((a) => a.kind === 'image')
  const documents = attachments.filter((a) => a.kind === 'document')

  return (
    <div className="space-y-3">
      <h3 className="text-base font-bold text-stone-900">添付ファイル</h3>
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {images.map((attachment) => (
            <a
              key={attachment.path}
              href={attachment.publicUrl}
              target="_blank"
              rel="noreferrer"
              className="relative aspect-square overflow-hidden rounded-lg border border-stone-200"
            >
              <Image
                src={attachment.publicUrl}
                alt={attachment.fileName}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 33vw, 200px"
              />
            </a>
          ))}
        </div>
      )}
      {documents.length > 0 && (
        <ul className="space-y-2">
          {documents.map((attachment) => (
            <li key={attachment.path}>
              <a
                href={attachment.publicUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium text-brand-primary hover:underline"
              >
                {attachment.fileName}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function ProjectCaseDetailSection({
  model,
  className = '',
}: {
  model: ProjectCaseDetailModel
  className?: string
}) {
  const title = getSafeDisplayText(model.title, '案件情報') ?? '案件情報'
  const description = getSafeDisplayText(model.description, '未設定') ?? '未設定'
  const companyName = getSafeDisplayText(model.companyName, '') ?? ''
  const jobLine = formatProjectJobCategoriesLine(model.requiredJobCategories)
  const jobBadges = filterSafeDisplayValues(model.requiredJobCategories)
  const qualifications = filterSafeDisplayValues(model.requiredQualifications)
  const logoFallback = (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-lg font-bold text-stone-400">
      {(companyName || title).charAt(0)}
    </div>
  )

  return (
    <section className={`space-y-4 rounded-lg border border-stone-200 bg-white p-4 ${className}`}>
      <h2 className="text-lg font-semibold text-stone-900">案件内容詳細</h2>

      <div>
        <p className="text-xs text-stone-500">
          投稿日: {new Date(model.createdAt).toLocaleDateString('ja-JP')}
        </p>
        <p className="mt-0.5 text-xs text-stone-500">
          募集期日: {formatDisplayDate(model.recruitmentDeadline)}
        </p>
        <h3 className="mt-2 font-serif text-xl font-bold text-stone-900">{title}</h3>
      </div>

      {(model.companyLogoUrl || companyName) && (
        <div className="flex items-center gap-3 border-t border-stone-100 pt-3">
          {model.companyLogoUrl ? (
            <FallbackImage
              src={model.companyLogoUrl}
              alt={`${companyName || '企業'} ロゴ`}
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-lg object-cover"
              unoptimized
              fallback={logoFallback}
            />
          ) : (
            logoFallback
          )}
          <p className="text-base font-semibold text-stone-900">{companyName || '企業名未設定'}</p>
        </div>
      )}

      <div className="space-y-4 border-t border-stone-100 pt-3">
        <InfoItem label="報酬条件" value={model.compensation || '未設定'} />
        <InfoItem label="作業内容" value={description} />
        {model.jobCategoriesAsBadges && jobBadges.length > 0 ? (
          <div>
            <dt className="text-sm font-medium text-stone-500">業種・工事種別</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {jobBadges.map((cat) => (
                <Badge key={cat} label={cat} variant="primary" />
              ))}
            </dd>
          </div>
        ) : (
          <InfoItem label="業種・工事種別" value={jobLine} />
        )}
        <InfoItem label="現場住所" value={model.location || '未設定'} />
        <InfoItem
          label="施工工事区分（新築 / 改修）"
          value={formatConstructionNewOrRenovation(model.constructionScopeNewOrRenovation)}
        />
        <InfoItem
          label="施工工事区分（民間 / 公共）"
          value={formatConstructionPrivateOrPublic(model.constructionScopePrivateOrPublic)}
        />
        <InfoItem label="建物種別" value={model.buildingType || '未設定'} />
        <InfoItem label="支払いスケジュール" value={model.paymentSchedule || '未設定'} />
        <InfoItem
          label="作業期間"
          value={formatWorkPeriodLine(model.startDate, model.endDate)}
        />
        <InfoItem label="必要人数" value={`${model.requiredHeadcount}名`} />
        {qualifications.length > 0 && (
          <div>
            <dt className="text-sm font-medium text-stone-500">必要な資格</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {qualifications.map((q) => (
                <Badge key={q} label={q} />
              ))}
            </dd>
          </div>
        )}
        {model.requiredExperienceYears != null && (
          <InfoItem label="経験年数" value={`${model.requiredExperienceYears}年以上`} />
        )}
      </div>

      {model.attachments.length > 0 && (
        <div className="border-t border-stone-100 pt-3">
          <AttachmentBlock attachments={model.attachments} />
        </div>
      )}

      {model.updatedAt && (
        <p className="border-t border-stone-100 pt-3 text-xs text-stone-500">
          更新日: {new Date(model.updatedAt).toLocaleDateString('ja-JP')}
        </p>
      )}
    </section>
  )
}
