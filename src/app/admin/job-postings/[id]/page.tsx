'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { groupBusinessCategoryLabels } from '@/lib/companies/business-categories'
import type { JobPostingStatus, CompanyStatus } from '@/types/domain'

interface AdminJobPostingDetail {
  id: string
  companyId: string
  referenceNumber: string
  title: string
  description: string
  state: string
  city: string
  station: string | null
  salary: string
  jobType: string
  benefits: string
  insurance: string
  preventSmoke: string
  workingHours: string
  holiday: string
  contractPeriod: string
  requirements: string | null
  headcount: number | null
  education: string | null
  trialPeriod: string | null
  businessContents: string | null
  jobInformation: string | null
  imageUrls: string[]
  isFeatured: boolean
  recommendedPoints: string[]
  status: JobPostingStatus
  rejectionReason: string | null
  publishedAt: string | null
  expiresAt: string | null
  createdAt: string
  updatedAt: string
  company: {
    id: string
    name: string
    address: string
    status: CompanyStatus
    strengths: string | null
    specialties: string | null
    businessCategoryLargeCodes: string[]
    businessCategorySmallCodes: string[]
  }
}

const STATUS_LABELS: Record<JobPostingStatus, { text: string; className: string }> = {
  under_review: { text: '審査中', className: 'bg-amber-100 text-amber-800' },
  published: { text: '公開中', className: 'bg-green-100 text-green-800' },
  rejected: { text: '差し戻し', className: 'bg-red-100 text-red-800' },
  closed: { text: '掲載終了', className: 'bg-stone-100 text-stone-800' },
  draft: { text: '下書き', className: 'bg-brand-primary-light text-brand-primary' },
}

const COMPANY_STATUS_LABELS: Record<CompanyStatus, string> = {
  provisional: '仮登録',
  active: '本登録',
  suspended: '停止',
}

const JOB_TYPE_LABELS: Record<string, string> = {
  full_time: '正社員',
  contract: '契約社員',
  dispatch: '派遣社員',
  part_time: 'パート・アルバイト',
  freelance: '業務委託',
}

const ADMIN_JOB_POSTING_RECOMMENDED_POINTS_MAX = 3
const ADMIN_JOB_POSTING_RECOMMENDED_POINT_MAX_LENGTH = 80

function normalizeRecommendedPoints(points: string[] | undefined): string[] {
  const normalized = (points ?? [])
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .slice(0, ADMIN_JOB_POSTING_RECOMMENDED_POINTS_MAX)

  while (normalized.length < ADMIN_JOB_POSTING_RECOMMENDED_POINTS_MAX) {
    normalized.push('')
  }

  return normalized
}

export default function AdminJobPostingDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [jobPosting, setJobPosting] = useState<AdminJobPostingDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [isFeatured, setIsFeatured] = useState(false)
  const [recommendedPoints, setRecommendedPoints] = useState<string[]>(
    normalizeRecommendedPoints([]),
  )
  const [metadataSaving, setMetadataSaving] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  const fetchJobPosting = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch(`/api/admin/job-postings/${id}`)
      if (!res.ok) throw new Error('Job posting not found')
      const data = await res.json()
      setJobPosting(data.jobPosting)
      setIsFeatured(Boolean(data.jobPosting.isFeatured))
      setRecommendedPoints(normalizeRecommendedPoints(data.jobPosting.recommendedPoints))
    } catch {
      setError('求人情報の取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchJobPosting()
  }, [fetchJobPosting])

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3000)
  }

  async function handleApprove() {
    if (!confirm('この求人を承認しますか？承認すると公開されます。')) return
    setActionLoading(true)
    try {
      const res = await fetch(`/api/admin/job-postings/${id}/approve`, { method: 'POST' })
      if (res.status === 409) {
        showToast('ステータスが変更されています。再読み込みしてください。', 'error')
        return
      }
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to approve')
      }
      showToast('求人を承認しました', 'success')
      fetchJobPosting()
    } catch (e) {
      showToast(e instanceof Error ? e.message : '承認に失敗しました', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleReject() {
    if (!rejectReason.trim()) return
    setActionLoading(true)
    try {
      const res = await fetch(`/api/admin/job-postings/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      })
      if (res.status === 409) {
        showToast('ステータスが変更されています。再読み込みしてください。', 'error')
        return
      }
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to reject')
      }
      setShowRejectModal(false)
      setRejectReason('')
      showToast('求人を差し戻しました', 'success')
      fetchJobPosting()
    } catch (e) {
      showToast(e instanceof Error ? e.message : '差し戻しに失敗しました', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleClose() {
    if (!confirm('この求人の掲載を終了しますか？')) return
    setActionLoading(true)
    try {
      const res = await fetch(`/api/admin/job-postings/${id}/close`, { method: 'POST' })
      if (res.status === 409) {
        showToast('ステータスが変更されています。再読み込みしてください。', 'error')
        return
      }
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to close')
      }
      showToast('求人の掲載を終了しました', 'success')
      fetchJobPosting()
    } catch (e) {
      showToast(e instanceof Error ? e.message : '掲載終了に失敗しました', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleMetadataSave() {
    setMetadataSaving(true)
    try {
      const res = await fetch(`/api/admin/job-postings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isFeatured,
          recommendedPoints,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: '保存に失敗しました' }))
        throw new Error(data.error || '保存に失敗しました')
      }
      showToast('注目求人設定を保存しました', 'success')
      await fetchJobPosting()
    } catch (e) {
      showToast(e instanceof Error ? e.message : '保存に失敗しました', 'error')
    } finally {
      setMetadataSaving(false)
    }
  }

  // Multibyte-aware character count
  const reasonCharCount = [...rejectReason].length

  if (loading) {
    return <div className="text-center py-12 text-stone-500">読み込み中...</div>
  }

  if (error || !jobPosting) {
    return <div className="text-center py-12 text-red-500">{error || '求人が見つかりません'}</div>
  }

  const canEditPromotionMetadata = ['draft', 'under_review', 'published'].includes(jobPosting.status)
  const metadataDirty =
    isFeatured !== jobPosting.isFeatured ||
    JSON.stringify(normalizeRecommendedPoints(recommendedPoints)) !==
      JSON.stringify(normalizeRecommendedPoints(jobPosting.recommendedPoints))
  const statusInfo = STATUS_LABELS[jobPosting.status]
  const businessCategoryGroups = groupBusinessCategoryLabels(
    jobPosting.company.businessCategoryLargeCodes,
    jobPosting.company.businessCategorySmallCodes,
  )
  const rejectionReasonText =
    jobPosting.rejectionReason?.trim() || '差し戻し理由は登録されていません。'

  return (
    <div>
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-6 py-3 rounded-lg shadow-lg text-white ${
            toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="mb-6 flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <button
            onClick={() => router.push('/admin/job-postings')}
            className="inline-flex min-h-11 items-center text-stone-600 hover:text-brand-primary"
          >
            &larr; 求人管理
          </button>
          <h1 className="break-words font-serif text-2xl font-bold text-stone-900">{jobPosting.title}</h1>
          <span className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-sm font-medium ${statusInfo.className}`}>
            {statusInfo.text}
          </span>
        </div>
      </div>

      {/* Rejection reason */}
      {jobPosting.status === 'rejected' && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm font-medium text-red-800">差し戻し理由:</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-red-700">
            {rejectionReasonText}
          </p>
        </div>
      )}

      {/* Basic Info + Employment Conditions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">基本情報</h2>
          <dl className="space-y-3">
            <InfoRow label="求人タイトル" value={jobPosting.title} />
            <InfoRow label="管理番号" value={jobPosting.referenceNumber} />
            <InfoRow label="勤務地" value={`${jobPosting.state}${jobPosting.city}`} />
            {jobPosting.station && <InfoRow label="最寄り駅" value={jobPosting.station} />}
            <InfoRow label="給与" value={jobPosting.salary} />
            <InfoRow label="雇用形態" value={JOB_TYPE_LABELS[jobPosting.jobType] ?? jobPosting.jobType} />
          </dl>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">勤務条件</h2>
          <dl className="space-y-3">
            <InfoRow label="勤務時間" value={jobPosting.workingHours} />
            <InfoRow label="休日" value={jobPosting.holiday} />
            <InfoRow label="契約期間" value={jobPosting.contractPeriod} />
            {jobPosting.trialPeriod && <InfoRow label="試用期間" value={jobPosting.trialPeriod} />}
          </dl>
        </div>
      </div>

      {/* Description */}
      <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
        <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">仕事内容</h2>
        <p className="text-sm text-stone-700 whitespace-pre-wrap">{jobPosting.description}</p>
      </div>

      {/* Benefits & Insurance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">待遇</h2>
          <dl className="space-y-3">
            <InfoRow label="福利厚生" value={jobPosting.benefits} />
            <InfoRow label="加入保険" value={jobPosting.insurance} />
            <InfoRow label="受動喫煙防止" value={jobPosting.preventSmoke} />
          </dl>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">応募要件</h2>
          <dl className="space-y-3">
            <InfoRow label="応募条件" value={jobPosting.requirements || '-'} />
            <InfoRow label="募集人数" value={jobPosting.headcount != null ? `${jobPosting.headcount}人` : '-'} />
            <InfoRow label="学歴条件" value={jobPosting.education || '-'} />
          </dl>
        </div>
      </div>

      {/* Supplementary Info */}
      {(jobPosting.businessContents || jobPosting.jobInformation) && (
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">補足</h2>
          <dl className="space-y-3">
            {jobPosting.businessContents && <InfoRow label="事業内容" value={jobPosting.businessContents} />}
            {jobPosting.jobInformation && <InfoRow label="職場情報・PR" value={jobPosting.jobInformation} />}
          </dl>
        </div>
      )}

      {/* Images */}
      {jobPosting.imageUrls.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">画像</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {jobPosting.imageUrls.map((url, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={i}
                src={url}
                alt={`求人画像 ${i + 1}`}
                className="rounded-lg object-cover w-full h-48"
              />
            ))}
          </div>
        </div>
      )}

      {/* Company Info */}
      <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
        <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">投稿企業情報</h2>
        <dl className="space-y-3">
          <InfoRow label="企業名" value={jobPosting.company.name} />
          <InfoRow label="所在地" value={jobPosting.company.address} />
          <InfoRow label="企業ステータス" value={COMPANY_STATUS_LABELS[jobPosting.company.status]} />
          <InfoRow label="得意分野" value={jobPosting.company.specialties || '-'} />
          <InfoRow label="強み" value={jobPosting.company.strengths || '-'} />
          <InfoRow
            label="対応業種"
            value={
              businessCategoryGroups.length > 0
                ? businessCategoryGroups
                    .flatMap((group) => (group.children.length > 0 ? group.children : [group.label]))
                    .join(' / ')
                : '未登録'
            }
          />
        </dl>
      </div>

      {/* Meta info */}
      <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
        <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">メタ情報</h2>
        <dl className="space-y-3">
          <InfoRow
            label="投稿日"
            value={new Date(jobPosting.createdAt).toLocaleDateString('ja-JP')}
          />
          <InfoRow
            label="更新日"
            value={new Date(jobPosting.updatedAt).toLocaleDateString('ja-JP')}
          />
          {jobPosting.publishedAt && (
            <InfoRow
              label="公開日"
              value={new Date(jobPosting.publishedAt).toLocaleDateString('ja-JP')}
            />
          )}
        </dl>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
        <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">注目表示設定</h2>
        <div className="space-y-5">
          <label className="flex items-start gap-3 text-sm text-stone-900">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-stone-300 text-brand-primary focus:ring-brand-primary"
              checked={isFeatured}
              onChange={(event) => setIsFeatured(event.target.checked)}
              disabled={!canEditPromotionMetadata || metadataSaving}
            />
            <span>
              <span className="block font-medium">注目求人として扱う</span>
              <span className="block text-xs text-stone-500">
                注目求人の表示対象として扱うかを、運営管理画面から切り替えます。
              </span>
            </span>
          </label>

          <div className="space-y-3">
            <p className="text-sm font-medium text-stone-900">おすすめポイント</p>
            <p className="text-xs text-stone-500">最大3件・各80文字。空欄は保存されません。</p>
            {recommendedPoints.map((point, index) => (
              <label key={index} className="block">
                <span className="mb-1 block text-xs text-stone-500">おすすめポイント{index + 1}</span>
                <input
                  type="text"
                  value={point}
                  maxLength={ADMIN_JOB_POSTING_RECOMMENDED_POINT_MAX_LENGTH}
                  onChange={(event) => {
                    const next = [...recommendedPoints]
                    next[index] = event.target.value
                    setRecommendedPoints(next)
                  }}
                  disabled={!canEditPromotionMetadata || metadataSaving}
                  className="min-h-11 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20 disabled:bg-stone-100 disabled:text-stone-500"
                />
              </label>
            ))}
          </div>

          {!canEditPromotionMetadata && (
            <p className="text-xs text-amber-700">
              注目求人設定は、下書き・審査中・公開中の求人のみ更新できます。
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleMetadataSave}
              disabled={!canEditPromotionMetadata || metadataSaving || !metadataDirty}
              className="min-h-11 rounded-lg bg-brand-primary px-5 py-2 text-sm font-medium text-white hover:bg-brand-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {metadataSaving ? '保存中...' : 'おすすめ設定を保存'}
            </button>
          </div>
        </div>
      </div>

      {/* Action Buttons - under_review */}
      {jobPosting.status === 'under_review' && (
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">審査アクション</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              onClick={handleApprove}
              disabled={actionLoading}
              className="min-h-11 rounded-lg bg-green-600 px-6 py-2 font-medium text-white hover:bg-green-700 disabled:opacity-50"
            >
              承認する
            </button>
            <button
              onClick={() => setShowRejectModal(true)}
              disabled={actionLoading}
              className="min-h-11 rounded-lg bg-amber-600 px-6 py-2 font-medium text-white hover:bg-amber-700 disabled:opacity-50"
            >
              差し戻す
            </button>
          </div>
        </div>
      )}

      {/* Action Buttons - published */}
      {jobPosting.status === 'published' && (
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">管理アクション</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              onClick={handleClose}
              disabled={actionLoading}
              className="min-h-11 rounded-lg bg-stone-600 px-6 py-2 font-medium text-white hover:bg-stone-700 disabled:opacity-50"
            >
              掲載終了する
            </button>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-brand-primary/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-lg mx-4">
            <h3 className="text-lg font-semibold text-stone-900 mb-4">差し戻し理由</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="差し戻し理由を入力してください..."
              rows={4}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
            />
            <p className={`text-xs mt-1 ${reasonCharCount > 1000 ? 'text-red-500' : 'text-stone-400'}`}>
              {reasonCharCount}/1000
            </p>
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => {
                  setShowRejectModal(false)
                  setRejectReason('')
                }}
                className="px-4 py-2 text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200"
              >
                キャンセル
              </button>
              <button
                onClick={handleReject}
                disabled={actionLoading || !rejectReason.trim() || reasonCharCount > 1000}
                className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50"
              >
                差し戻す
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
      <dt className="shrink-0 text-sm text-stone-500 sm:w-32">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-stone-900">{value}</dd>
    </div>
  )
}
