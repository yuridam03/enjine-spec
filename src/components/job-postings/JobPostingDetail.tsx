'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { JobPostingStatusBadge } from './JobPostingStatusBadge'
import { JobPostingForm } from './JobPostingForm'
import { JobPostingImageUpload } from './JobPostingImageUpload'
import { FallbackImage } from '@/components/ui/FallbackImage'
import { getJobPostingBusinessCategoryGroups } from '@/lib/job-postings/business-category-display'
import type { JobPostingResponse } from '@/lib/job-postings/helpers'
import { getSafeDisplayText } from '@/lib/render-guards'

interface JobPostingDetailProps {
  jobPosting: JobPostingResponse
  enableAiDescriptionDraft?: boolean
  notice?: string | null
}

const JOB_TYPE_LABELS: Record<string, string> = {
  full_time: '正社員',
  contract: '契約社員',
  dispatch: '派遣社員',
  part_time: 'パート・アルバイト',
  freelance: '業務委託'
}

export function JobPostingDetail({
  jobPosting,
  enableAiDescriptionDraft = false,
  notice = null,
}: JobPostingDetailProps) {
  const router = useRouter()
  const [isEditing, setIsEditing] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const title = getSafeDisplayText(jobPosting.title, '求人情報') ?? '求人情報'
  const rejectionReason =
    getSafeDisplayText(jobPosting.rejectionReason, '理由を確認中です') ?? '理由を確認中です'
  const businessCategoryGroups = getJobPostingBusinessCategoryGroups({
    businessCategoryLargeCodes: jobPosting.companyBusinessCategoryLargeCodes,
    businessCategorySmallCodes: jobPosting.companyBusinessCategorySmallCodes,
  })
  const photoFallback = <div className="absolute inset-0 bg-stone-100" aria-hidden="true" />

  const canEdit =
    jobPosting.status === 'draft' ||
    jobPosting.status === 'rejected' ||
    jobPosting.status === 'published'
  const canSubmit = jobPosting.status === 'draft'
  const canDelete = jobPosting.status === 'draft'
  const canClose = jobPosting.status === 'published'
  const canManageImages =
    jobPosting.status === 'draft' || jobPosting.status === 'rejected'

  const handleSubmitForReview = useCallback(async () => {
    if (isSubmitting) return
    setIsSubmitting(true)
    setActionError(null)

    try {
      const res = await fetch(`/api/job-postings/${jobPosting.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })

      if (res.ok) {
        router.refresh()
      } else if (res.status === 401 || res.status === 403) {
        window.location.href = '/auth/login'
      } else {
        const data = await res.json()
        setActionError(data.error || '審査提出に失敗しました')
      }
    } catch {
      setActionError('通信エラーが発生しました')
    } finally {
      setIsSubmitting(false)
    }
  }, [isSubmitting, jobPosting.id, router])

  const handleDelete = useCallback(async () => {
    if (!confirm('この求人を削除しますか？')) return
    if (isSubmitting) return
    setIsSubmitting(true)
    setActionError(null)

    try {
      const res = await fetch(`/api/job-postings/${jobPosting.id}`, {
        method: 'DELETE'
      })

      if (res.ok) {
        router.push('/job-postings')
      } else if (res.status === 401 || res.status === 403) {
        window.location.href = '/auth/login'
      } else {
        const data = await res.json()
        setActionError(data.error || '削除に失敗しました')
      }
    } catch {
      setActionError('通信エラーが発生しました')
    } finally {
      setIsSubmitting(false)
    }
  }, [isSubmitting, jobPosting.id, router])

  const handleClose = useCallback(async () => {
    if (!confirm('この求人の掲載を終了しますか？')) return
    if (isSubmitting) return
    setIsSubmitting(true)
    setActionError(null)

    try {
      const res = await fetch(`/api/job-postings/${jobPosting.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })

      if (res.ok) {
        router.refresh()
      } else if (res.status === 401 || res.status === 403) {
        window.location.href = '/auth/login'
      } else {
        const data = await res.json()
        setActionError(data.error || '掲載終了に失敗しました')
      }
    } catch {
      setActionError('通信エラーが発生しました')
    } finally {
      setIsSubmitting(false)
    }
  }, [isSubmitting, jobPosting.id, router])

  if (isEditing) {
    return (
      <div className="space-y-4">
        <h1 className="font-serif text-xl font-bold text-stone-900">求人編集</h1>
        <JobPostingForm
          mode="edit"
          initialData={jobPosting}
          onCancel={() => setIsEditing(false)}
          enableAiDescriptionDraft={enableAiDescriptionDraft}
        />
      </div>
    )
  }

  const location = [jobPosting.state, jobPosting.city].filter(Boolean).join(' ')

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <h1 className="font-serif text-xl font-bold text-stone-900">{title}</h1>
        <JobPostingStatusBadge status={jobPosting.status} />
      </div>

      {/* Rejection reason */}
      {jobPosting.status === 'rejected' && jobPosting.rejectionReason && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm font-medium text-red-700">差し戻し理由:</p>
          <p className="mt-1 text-sm text-red-700">{rejectionReason}</p>
        </div>
      )}

      {notice === 'resubmitted' && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3">
          <p className="text-sm text-green-700">再審査へ提出しました。</p>
        </div>
      )}

      {/* Under review message */}
      {jobPosting.status === 'under_review' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm text-amber-700">運営による審査中です。承認後に公開されます。</p>
        </div>
      )}

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">{actionError}</p>
        </div>
      )}

      {/* Details */}
      <div className="space-y-4">
        <InfoItem label="仕事内容" value={jobPosting.description} />
        {location && <InfoItem label="勤務地" value={location} />}
        {jobPosting.station && <InfoItem label="最寄り駅" value={jobPosting.station} />}
        <InfoItem label="給与" value={jobPosting.salary} />
        <InfoItem
          label="雇用形態"
          value={JOB_TYPE_LABELS[jobPosting.jobType] ?? jobPosting.jobType}
        />
        <InfoItem label="福利厚生" value={jobPosting.benefits} />
        <InfoItem label="加入保険" value={jobPosting.insurance} />
        <InfoItem label="受動喫煙防止措置" value={jobPosting.preventSmoke} />
        <InfoItem label="勤務時間" value={jobPosting.workingHours} />
        <InfoItem label="休日" value={jobPosting.holiday} />
        <InfoItem label="契約期間" value={jobPosting.contractPeriod} />
        {jobPosting.requirements && <InfoItem label="応募条件" value={jobPosting.requirements} />}
        {jobPosting.headcount != null && (
          <InfoItem label="募集人数" value={`${jobPosting.headcount}名`} />
        )}
        {jobPosting.education && <InfoItem label="学歴" value={jobPosting.education} />}
        {jobPosting.trialPeriod && <InfoItem label="試用期間" value={jobPosting.trialPeriod} />}
        {jobPosting.businessContents && (
          <InfoItem label="事業内容" value={jobPosting.businessContents} />
        )}
        {jobPosting.jobInformation && (
          <InfoItem label="職場情報・PR" value={jobPosting.jobInformation} />
        )}
        <BusinessCategoryInfoItem businessCategoryGroups={businessCategoryGroups} />
      </div>

      {/* Images */}
      {canManageImages ? (
        <JobPostingImageUpload jobPostingId={jobPosting.id} initialImages={jobPosting.imageUrls} />
      ) : jobPosting.imageUrls.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900">求人画像</h2>
          <div className="grid grid-cols-3 gap-2">
            {jobPosting.imageUrls.map((url, index) => (
              <div key={url} className="relative aspect-square overflow-hidden rounded-lg">
                <FallbackImage
                  src={url}
                  alt={`求人写真 ${index + 1}`}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 33vw, 200px"
                  fallback={photoFallback}
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Action buttons */}
      <div className="space-y-2 pt-2">
        {canEdit && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            disabled={isSubmitting}
            className="bg-brand-primary hover:bg-brand-primary-hover w-full rounded-lg px-4 py-3 text-base font-medium text-white disabled:opacity-50"
          >
            {jobPosting.status === 'published'
              ? '編集して再審査へ'
              : jobPosting.status === 'rejected'
                ? '修正して再編集'
                : '編集'}
          </button>
        )}
        {canSubmit && (
          <button
            type="button"
            onClick={handleSubmitForReview}
            disabled={isSubmitting}
            className="border-brand-primary text-brand-primary hover:bg-brand-primary-light w-full rounded-lg border px-4 py-3 text-base font-medium disabled:opacity-50"
          >
            {isSubmitting ? '送信中...' : '審査に提出'}
          </button>
        )}
        {canClose && (
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="w-full rounded-lg border border-stone-300 px-4 py-3 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            {isSubmitting ? '処理中...' : '掲載を終了'}
          </button>
        )}
        {canDelete && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={isSubmitting}
            className="w-full rounded-lg border border-red-300 px-4 py-3 text-base font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            {isSubmitting ? '削除中...' : '削除'}
          </button>
        )}
      </div>

      {/* Back link */}
      <div className="pt-2">
        <Link href="/job-postings" className="text-brand-primary hover:text-brand-primary text-sm">
          ← 自社求人一覧に戻る
        </Link>
      </div>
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

function BusinessCategoryInfoItem({
  businessCategoryGroups,
}: {
  businessCategoryGroups: Array<{ code: string; label: string; children: string[] }>
}) {
  const labels = businessCategoryGroups.flatMap((group) =>
    group.children.length > 0 ? group.children : [group.label],
  )

  return (
    <div>
      <dt className="text-sm font-medium text-stone-500">対応業種</dt>
      {labels.length > 0 ? (
        <dd className="mt-2 flex flex-wrap gap-2">
          {labels.map((label) => (
            <span
              key={label}
              className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700"
            >
              {label}
            </span>
          ))}
        </dd>
      ) : (
        <dd className="mt-1 text-base text-stone-900">未登録</dd>
      )}
    </div>
  )
}
