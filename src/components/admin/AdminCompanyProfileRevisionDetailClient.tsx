'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AdminCompanyProfileRevisionDetail } from '@/lib/admin/company-profile-revisions/data'

export default function AdminCompanyProfileRevisionDetailClient({
  revision,
}: {
  revision: AdminCompanyProfileRevisionDetail
}) {
  const router = useRouter()
  const [rejectReason, setRejectReason] = useState(revision.rejectionReason ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleApprove() {
    if (isSubmitting || revision.status !== 'pending_review') return

    setIsSubmitting(true)
    setNotice(null)
    setError(null)
    try {
      const response = await fetch(
        `/api/admin/company-profile-revisions/${revision.id}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reviewSnapshotVersion: revision.reviewSnapshotVersion,
          }),
        },
      )

      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error || '会社情報修正の承認に失敗しました')
      }

      setNotice('会社情報修正を承認しました')
      router.refresh()
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : '会社情報修正の承認に失敗しました',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleReject() {
    if (isSubmitting || revision.status !== 'pending_review') return
    if (!rejectReason.trim()) {
      setError('差し戻し理由を入力してください')
      return
    }

    setIsSubmitting(true)
    setNotice(null)
    setError(null)
    try {
      const response = await fetch(
        `/api/admin/company-profile-revisions/${revision.id}/reject`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: rejectReason.trim() }),
        },
      )

      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error || '会社情報修正の差し戻しに失敗しました')
      }

      setNotice('会社情報修正を差し戻しました')
      router.refresh()
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : '会社情報修正の差し戻しに失敗しました',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-stone-500">企業</p>
            <h2 className="font-serif text-xl font-bold text-stone-900">
              {revision.companyName}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              申請者: {revision.requestedByName ?? revision.requestedByUserId}
              {revision.requestedByEmail ? ` / ${revision.requestedByEmail}` : ''}
            </p>
            <p className="mt-1 text-sm text-stone-600">
              申請日時: {new Date(revision.submittedAt).toLocaleString('ja-JP')}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-sm font-medium ${
              revision.status === 'pending_review'
                ? 'bg-amber-100 text-amber-800'
                : revision.status === 'approved'
                  ? 'bg-green-100 text-green-800'
                  : 'bg-red-100 text-red-800'
            }`}
          >
            {revision.status === 'pending_review'
              ? '承認待ち'
              : revision.status === 'approved'
                ? '承認済み'
                : '差し戻し'}
          </span>
        </div>

        {notice && (
          <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {notice}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
        <h3 className="font-serif text-lg font-bold text-stone-900">変更差分</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[40rem]">
            <thead className="border-b border-stone-200">
              <tr className="text-left text-xs uppercase text-stone-500">
                <th className="px-3 py-2">項目</th>
                <th className="px-3 py-2">承認済み</th>
                <th className="px-3 py-2">申請内容</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm text-stone-700">
              {revision.diff.map((item) => (
                <tr key={item.field}>
                  <td className="px-3 py-3 font-medium text-stone-900">{item.label}</td>
                  <td className="px-3 py-3 whitespace-pre-wrap">{item.oldValue ?? '未設定'}</td>
                  <td className="px-3 py-3 whitespace-pre-wrap">{item.newValue ?? '未設定'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
          <h3 className="font-serif text-lg font-bold text-stone-900">承認済みプロフィール</h3>
          <SnapshotSummary snapshot={revision.approvedSnapshot} />
        </div>
        <div className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
          <h3 className="font-serif text-lg font-bold text-stone-900">申請中プロフィール</h3>
          <SnapshotSummary snapshot={revision.proposedSnapshot} />
        </div>
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
        <h3 className="font-serif text-lg font-bold text-stone-900">直近の履歴</h3>
        <div className="mt-4 space-y-3">
          {revision.recentRevisions.map((item) => (
            <div key={item.id} className="rounded-md border border-stone-200 px-4 py-3 text-sm">
              <p className="font-medium text-stone-900">
                {item.status === 'pending_review'
                  ? '承認待ち'
                  : item.status === 'approved'
                    ? '承認済み'
                    : '差し戻し'}
              </p>
              <p className="mt-1 text-stone-600">
                申請: {new Date(item.submittedAt).toLocaleString('ja-JP')}
              </p>
              {item.reviewedAt && (
                <p className="mt-1 text-stone-600">
                  審査: {new Date(item.reviewedAt).toLocaleString('ja-JP')}
                </p>
              )}
              {item.rejectionReason && (
                <p className="mt-1 whitespace-pre-wrap text-red-700">
                  差し戻し理由: {item.rejectionReason}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {revision.status === 'pending_review' && (
        <section className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
          <h3 className="font-serif text-lg font-bold text-stone-900">審査操作</h3>
          <div className="mt-4 space-y-4">
            <textarea
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              rows={4}
              className="w-full rounded-lg border border-stone-300 px-4 py-3 text-sm focus:border-brand-primary focus:ring-2 focus:ring-brand-primary"
              placeholder="差し戻し理由を入力してください"
            />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleApprove}
                disabled={isSubmitting}
                className="min-h-11 rounded-lg bg-green-700 px-5 py-3 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-50"
              >
                承認する
              </button>
              <button
                type="button"
                onClick={handleReject}
                disabled={isSubmitting}
                className="min-h-11 rounded-lg bg-red-700 px-5 py-3 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
              >
                差し戻す
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

function SnapshotSummary({
  snapshot,
}: {
  snapshot: AdminCompanyProfileRevisionDetail['approvedSnapshot']
}) {
  return (
    <dl className="mt-4 space-y-3 text-sm text-stone-700">
      <SummaryRow label="企業名" value={snapshot.name} />
      <SummaryRow label="所在地" value={snapshot.address} />
      <SummaryRow label="連絡先" value={snapshot.contactInfo} />
      <SummaryRow label="建設業許可番号" value={snapshot.constructionLicenseNumber} />
      <SummaryRow label="適格請求書登録番号" value={snapshot.invoiceRegistrationNumber} />
      <SummaryRow label="ホームページ" value={snapshot.websiteUrl} />
      <SummaryRow label="Instagram" value={snapshot.instagramUrl} />
      <SummaryRow label="X" value={snapshot.xUrl} />
      <SummaryRow label="Facebook" value={snapshot.facebookUrl} />
      <SummaryRow
        label="対応可能エリア"
        value={snapshot.serviceAreaPrefectures.length > 0 ? snapshot.serviceAreaPrefectures.join('、') : null}
      />
      <SummaryRow
        label="対応業種（大カテゴリ）"
        value={
          snapshot.businessCategoryLargeCodes.length > 0
            ? snapshot.businessCategoryLargeCodes.join('、')
            : null
        }
      />
      <SummaryRow
        label="対応業種（小カテゴリ）"
        value={
          snapshot.businessCategorySmallCodes.length > 0
            ? snapshot.businessCategorySmallCodes.join('、')
            : null
        }
      />
      <SummaryRow label="得意分野" value={snapshot.specialties} />
      <SummaryRow label="強み・こだわり" value={snapshot.strengths} />
    </dl>
  )
}

function SummaryRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-stone-500">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap text-stone-900">{value || '未設定'}</dd>
    </div>
  )
}
