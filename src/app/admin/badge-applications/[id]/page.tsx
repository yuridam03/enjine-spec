'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { BADGE_TYPE_LABELS } from '@/lib/badges/helpers'
import type { BadgeApplicationResponse } from '@/lib/badges/helpers'
import { ConstructionLicenseReview } from '@/components/admin/badges/ConstructionLicenseReview'
import { InsuranceReview } from '@/components/admin/badges/InsuranceReview'
import { CcusReview } from '@/components/admin/badges/CcusReview'
import { GreensiteReview } from '@/components/admin/badges/GreensiteReview'
import type { ConstructionLicenseMetadata } from '@/types/domain'
import type { InsuranceMetadata } from '@/lib/badges/insurance-service'
import type { CcusBadgeMetadata } from '@/lib/badges/ccus-config'
import type { GreensiteBadgeMetadata } from '@/lib/badges/greensite-config'

interface DocumentInfo {
  path: string
  signedUrl: string
  filename: string
}

interface ApplicationDetail extends BadgeApplicationResponse {
  companyName: string
  applicantName: string
}

const STATUS_LABEL: Record<string, { text: string; className: string }> = {
  submitted: { text: '未審査', className: 'bg-amber-100 text-amber-800' },
  under_review: { text: '審査中', className: 'bg-blue-100 text-blue-800' },
  approved: { text: '承認済', className: 'bg-green-100 text-green-800' },
  rejected: { text: '差し戻し', className: 'bg-red-100 text-red-800' },
}

export default function AdminBadgeApplicationDetailPage() {
  const params = useParams()
  const router = useRouter()
  const id = params.id as string

  const [application, setApplication] = useState<ApplicationDetail | null>(null)
  const [documents, setDocuments] = useState<DocumentInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [processing, setProcessing] = useState(false)
  const [rejectModal, setRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [adminNotes, setAdminNotes] = useState('')

  const fetchDetail = useCallback(async () => {
    setLoading(true)
    try {
      const [appRes, docsRes] = await Promise.all([
        fetch(`/api/admin/badge-applications/${id}`),
        fetch(`/api/admin/badge-applications/${id}/documents`),
      ])

      if (!appRes.ok) throw new Error('Application not found')
      const appData = await appRes.json()
      setApplication(appData)

      if (docsRes.ok) {
        const docsData = await docsRes.json()
        setDocuments(docsData.documents ?? [])
      }
    } catch {
      setError('申請情報の取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000)
      return () => clearTimeout(timer)
    }
  }, [toast])

  const isReviewable = application?.status === 'submitted' || application?.status === 'under_review'

  async function handleApprove() {
    if (!confirm('この申請を承認しますか？')) return

    setProcessing(true)
    try {
      const body: Record<string, unknown> = {}
      if (adminNotes.trim()) body.adminNotes = adminNotes.trim()

      const res = await fetch(`/api/admin/badge-applications/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '承認に失敗しました')
      }
      setToast({ type: 'success', message: '承認しました' })
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '承認に失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleConstructionLicenseApprove(
    metadata: ConstructionLicenseMetadata,
    expiresAt: string,
    notes: string,
  ) {
    setProcessing(true)
    try {
      const body: Record<string, unknown> = {
        metadata,
        expiresAt,
      }
      if (notes) body.adminNotes = notes

      const res = await fetch(`/api/admin/badge-applications/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '承認に失敗しました')
      }
      setToast({ type: 'success', message: '承認しました' })
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '承認に失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleConstructionLicenseReject(reason: string, notes: string) {
    setProcessing(true)
    try {
      const body: Record<string, string> = { rejectionReason: reason }
      if (notes) body.adminNotes = notes

      const res = await fetch(`/api/admin/badge-applications/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '差し戻しに失敗しました')
      }
      setToast({ type: 'success', message: '差し戻しました' })
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '差し戻しに失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleInsuranceApprove(
    metadata: InsuranceMetadata,
    expiresAt: string,
    notes: string,
  ) {
    setProcessing(true)
    try {
      const body: Record<string, unknown> = {
        metadata,
        expiresAt,
      }
      if (notes) body.adminNotes = notes

      const res = await fetch(`/api/admin/badge-applications/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '承認に失敗しました')
      }
      setToast({ type: 'success', message: '承認しました' })
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '承認に失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleCcusApprove(
    metadata: CcusBadgeMetadata,
    expiresAt: string,
    notes: string,
  ) {
    setProcessing(true)
    try {
      const body: Record<string, unknown> = {
        metadata,
        expiresAt,
      }
      if (notes) body.adminNotes = notes

      const res = await fetch(`/api/admin/badge-applications/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '承認に失敗しました')
      }
      setToast({ type: 'success', message: '承認しました' })
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '承認に失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleCcusReject(reason: string, notes: string) {
    setProcessing(true)
    try {
      const body: Record<string, string> = { rejectionReason: reason }
      if (notes) body.adminNotes = notes

      const res = await fetch(`/api/admin/badge-applications/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '差し戻しに失敗しました')
      }
      setToast({ type: 'success', message: '差し戻しました' })
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '差し戻しに失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleGreensiteApprove(
    metadata: GreensiteBadgeMetadata,
    expiresAt: string,
    notes: string,
  ) {
    setProcessing(true)
    try {
      const body: Record<string, unknown> = {
        metadata,
        expiresAt,
      }
      if (notes) body.adminNotes = notes

      const res = await fetch(`/api/admin/badge-applications/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '承認に失敗しました')
      }
      setToast({ type: 'success', message: '承認しました' })
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '承認に失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleGreensiteReject(reason: string, notes: string) {
    setProcessing(true)
    try {
      const body: Record<string, string> = { rejectionReason: reason }
      if (notes) body.adminNotes = notes

      const res = await fetch(`/api/admin/badge-applications/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '差し戻しに失敗しました')
      }
      setToast({ type: 'success', message: '差し戻しました' })
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '差し戻しに失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleInsuranceReject(reason: string, notes: string) {
    setProcessing(true)
    try {
      const body: Record<string, string> = { rejectionReason: reason }
      if (notes) body.adminNotes = notes

      const res = await fetch(`/api/admin/badge-applications/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '差し戻しに失敗しました')
      }
      setToast({ type: 'success', message: '差し戻しました' })
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '差し戻しに失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleReject() {
    const trimmed = rejectReason.trim()
    if (!trimmed) return

    setProcessing(true)
    try {
      const body: Record<string, string> = { rejectionReason: trimmed }
      if (adminNotes.trim()) body.adminNotes = adminNotes.trim()

      const res = await fetch(`/api/admin/badge-applications/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '差し戻しに失敗しました')
      }
      setToast({ type: 'success', message: '差し戻しました' })
      setRejectModal(false)
      setRejectReason('')
      setTimeout(() => router.push('/admin/badge-applications'), 1500)
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '差し戻しに失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-stone-500">読み込み中...</div>
  }

  if (error || !application) {
    return <div className="text-center py-12 text-red-500">{error || '申請が見つかりません'}</div>
  }

  const badgeLabel = BADGE_TYPE_LABELS[application.badgeType as keyof typeof BADGE_TYPE_LABELS] ?? application.badgeType
  const statusInfo = STATUS_LABEL[application.status]
  const formData = (application.formData ?? {}) as Record<string, unknown>

  return (
    <div>
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium ${
            toast.type === 'success' ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="mb-6">
        <Link
          href="/admin/badge-applications"
          className="text-sm text-stone-600 hover:text-stone-900"
        >
          &larr; バッジ申請一覧に戻る
        </Link>
      </div>

      <div className="flex items-center justify-between mb-6">
        <h1 className="font-serif text-2xl font-bold text-stone-900">バッジ申請詳細</h1>
        {statusInfo && (
          <span className={`inline-block px-3 py-1 text-sm font-medium rounded-full ${statusInfo.className}`}>
            {statusInfo.text}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Application info */}
        <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
            申請情報
          </h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-stone-500">企業名</p>
              <Link
                href={`/admin/companies/${application.companyId}`}
                className="text-brand-primary hover:underline font-medium"
              >
                {application.companyName}
              </Link>
            </div>
            <div>
              <p className="text-stone-500">バッジタイプ</p>
              <p className="text-stone-900 font-medium">{badgeLabel}</p>
            </div>
            <div>
              <p className="text-stone-500">申請者</p>
              <p className="text-stone-900">{application.applicantName}</p>
            </div>
            <div>
              <p className="text-stone-500">申請日時</p>
              <p className="text-stone-900">
                {new Date(application.createdAt).toLocaleString('ja-JP')}
              </p>
            </div>
          </div>
        </div>

        {/* Form data */}
        <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
            申請フォームデータ
          </h2>
          {Object.keys(formData).length === 0 ? (
            <p className="text-sm text-stone-400">フォームデータなし</p>
          ) : (
            <div className="space-y-2">
              {Object.entries(formData).map(([key, value]) => (
                <div key={key} className="flex text-sm">
                  <span className="text-stone-500 w-40 flex-shrink-0">{key}</span>
                  <span className="text-stone-900">{String(value)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Documents */}
      <div className="mt-6 bg-white border border-stone-200 rounded-lg p-6 space-y-4">
        <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
          提出書類
        </h2>
        {documents.length === 0 ? (
          <p className="text-sm text-stone-400">
            {application.status === 'approved' || application.status === 'rejected'
              ? '書類は審査完了後に削除されています'
              : '提出書類なし'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {documents.map((doc) => {
              const isImage = /\.(jpg|jpeg|png)$/i.test(doc.filename)
              const isPdf = /\.pdf$/i.test(doc.filename)
              return (
                <div key={doc.path} className="border border-stone-200 rounded-lg overflow-hidden">
                  {isImage && (
                    <a href={doc.signedUrl} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={doc.signedUrl}
                        alt={doc.filename}
                        className="w-full h-48 object-contain bg-stone-50 cursor-pointer hover:opacity-80"
                      />
                    </a>
                  )}
                  {isPdf && (
                    <div className="h-48 bg-stone-50 flex items-center justify-center">
                      <a
                        href={doc.signedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand-primary hover:underline text-sm"
                      >
                        PDFを開く
                      </a>
                    </div>
                  )}
                  <div className="px-3 py-2 bg-white border-t border-stone-200">
                    <p className="text-xs text-stone-600 truncate">{doc.filename}</p>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Badge-type specific review UI */}
      {application.badgeType === 'construction_license' ? (
        <div className="mt-6">
          <ConstructionLicenseReview
            applicationData={formData}
            companyName={application.companyName}
            companyId={application.companyId}
            isReviewable={isReviewable}
            onApprove={handleConstructionLicenseApprove}
            onReject={handleConstructionLicenseReject}
            processing={processing}
          />
        </div>
      ) : application.badgeType === 'insurance' ? (
        <div className="mt-6">
          <InsuranceReview
            applicationData={formData}
            companyName={application.companyName}
            isReviewable={isReviewable}
            onApprove={handleInsuranceApprove}
            onReject={handleInsuranceReject}
            processing={processing}
          />
        </div>
      ) : application.badgeType === 'ccus' ? (
        <div className="mt-6">
          <CcusReview
            applicationData={formData}
            companyName={application.companyName}
            isReviewable={isReviewable}
            onApprove={handleCcusApprove}
            onReject={handleCcusReject}
            processing={processing}
          />
        </div>
      ) : application.badgeType === 'greensite' ? (
        <div className="mt-6">
          <GreensiteReview
            applicationData={formData}
            companyName={application.companyName}
            isReviewable={isReviewable}
            onApprove={handleGreensiteApprove}
            onReject={handleGreensiteReject}
            processing={processing}
          />
        </div>
      ) : (
        <>
          {/* Generic review actions */}
          {isReviewable && (
            <div className="mt-6 bg-white border border-stone-200 rounded-lg p-6 space-y-4">
              <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
                審査アクション
              </h2>

              {/* Admin notes */}
              <div>
                <label htmlFor="adminNotes" className="block text-sm font-medium text-stone-700 mb-1">
                  管理者メモ（任意）
                </label>
                <textarea
                  id="adminNotes"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="管理者向けメモ..."
                  rows={3}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary resize-none"
                />
              </div>

              <div className="flex gap-3">
                <button
                  onClick={handleApprove}
                  disabled={processing}
                  className="px-6 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  承認する
                </button>
                <button
                  onClick={() => setRejectModal(true)}
                  disabled={processing}
                  className="px-6 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  差し戻す
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Rejection reason (for already rejected) */}
      {application.status === 'rejected' && application.rejectionReason && (
        <div className="mt-6 bg-red-50 border border-red-200 rounded-lg p-6">
          <h2 className="text-sm font-semibold text-red-700 mb-2">差し戻し理由</h2>
          <p className="text-sm text-red-700">{application.rejectionReason}</p>
        </div>
      )}

      {/* Generic Reject Modal (non-construction_license) */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-primary/50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md mx-4">
            <h2 className="text-lg font-bold text-stone-900 mb-2">バッジ申請の差し戻し</h2>
            <p className="text-sm text-stone-600 mb-4">
              差し戻し理由を入力してください。企業ユーザーに通知されます。
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="差し戻し理由を入力..."
              maxLength={1000}
              rows={4}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary resize-none"
            />
            <p className="text-xs text-stone-400 mt-1 text-right">
              {rejectReason.length}/1000
            </p>
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => {
                  setRejectModal(false)
                  setRejectReason('')
                }}
                className="px-4 py-2 text-sm text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200"
              >
                キャンセル
              </button>
              <button
                onClick={handleReject}
                disabled={!rejectReason.trim() || processing}
                className="px-4 py-2 text-sm text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                差し戻しを実行
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
