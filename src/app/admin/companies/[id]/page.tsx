'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Image from 'next/image'
import type { CompanyStatus } from '@/types/domain'
import { AdminCompanyMergePanel } from '@/components/admin/AdminCompanyMergePanel'

interface AdminCompanyDetail {
  id: string
  name: string
  address: string
  contactInfo: string
  constructionLicenseNumber: string | null
  strengths: string | null
  specialties: string | null
  logoUrl: string | null
  photoUrls: string[]
  status: CompanyStatus
  receivingInterest: string
  identityVerificationStatus: string
  antiSocialCheckStatus: string
  referralCode: string
  referralCount: number
  referralBadge: string | null
  averageRating: number
  rejectionReason: string | null
  mergedIntoCompanyId?: string | null
  mergedAt?: string | null
  mergeNote?: string | null
  createdAt: string
  updatedAt: string
}

const STATUS_LABELS: Record<CompanyStatus, { text: string; className: string }> = {
  provisional: { text: '仮登録', className: 'bg-amber-100 text-amber-800' },
  active: { text: '本登録', className: 'bg-green-100 text-green-800' },
  suspended: { text: '停止', className: 'bg-red-100 text-red-800' },
}

const IDENTITY_STATUS_LABELS: Record<string, string> = {
  none: '未実施',
  pending: '審査中',
  verified: '認証済み',
  failed: '失敗',
}

const ANTI_SOCIAL_STATUS_LABELS: Record<string, string> = {
  none: '未実施',
  pending: '審査中',
  verified: '認証済み',
  failed: '不合格',
}

export default function AdminCompanyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [company, setCompany] = useState<AdminCompanyDetail | null>(null)
  const [mergedTarget, setMergedTarget] = useState<{ id: string; name: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  const fetchCompany = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/companies/${id}`)
      if (!res.ok) throw new Error('Company not found')
      const data = await res.json()
      setCompany(data.company)
      setMergedTarget(data.mergedTarget ?? null)
    } catch {
      setError('企業情報の取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchCompany()
  }, [fetchCompany])

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3000)
  }

  async function handleApprove() {
    if (!confirm('この企業を承認しますか？')) return
    setActionLoading(true)
    try {
      const res = await fetch(`/api/admin/companies/${id}/approve`, { method: 'POST' })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to approve')
      }
      showToast('企業を承認しました', 'success')
      router.push('/admin/companies')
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
      const res = await fetch(`/api/admin/companies/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to reject')
      }
      setShowRejectModal(false)
      setRejectReason('')
      showToast('企業を差し戻しました', 'success')
      router.push('/admin/companies')
    } catch (e) {
      showToast(e instanceof Error ? e.message : '差し戻しに失敗しました', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleSuspend() {
    if (!confirm('この企業を停止しますか？この操作は元に戻せません。')) return
    setActionLoading(true)
    try {
      const res = await fetch(`/api/admin/companies/${id}/suspend`, { method: 'POST' })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to suspend')
      }
      showToast('企業を停止しました', 'success')
      router.push('/admin/companies')
    } catch (e) {
      showToast(e instanceof Error ? e.message : '停止に失敗しました', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-stone-500">読み込み中...</div>
  }

  if (error || !company) {
    return <div className="text-center py-12 text-red-500">{error || '企業が見つかりません'}</div>
  }

  const statusInfo = STATUS_LABELS[company.status]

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
            onClick={() => router.push('/admin/companies')}
            className="inline-flex min-h-11 items-center text-stone-600 hover:text-brand-primary"
          >
            &larr; 一覧へ戻る
          </button>
          <h1 className="break-words font-serif text-2xl font-bold text-stone-900">{company.name}</h1>
          <span className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-sm font-medium ${statusInfo.className}`}>
            {statusInfo.text}
          </span>
        </div>
      </div>

      {/* Company Info */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">基本情報</h2>
          <dl className="space-y-3">
            <InfoRow label="所在地" value={company.address} />
            <InfoRow label="連絡先" value={company.contactInfo} />
            <InfoRow label="建設業許可番号" value={company.constructionLicenseNumber || '-'} />
            <InfoRow label="紹介コード" value={company.referralCode} />
            <InfoRow label="紹介数" value={String(company.referralCount)} />
            <InfoRow label="平均評価" value={company.averageRating > 0 ? String(company.averageRating) : '-'} />
            <InfoRow
              label="登録日"
              value={new Date(company.createdAt).toLocaleDateString('ja-JP')}
            />
            <InfoRow
              label="更新日"
              value={new Date(company.updatedAt).toLocaleDateString('ja-JP')}
            />
          </dl>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">詳細情報</h2>
          <dl className="space-y-3">
            <InfoRow label="強み" value={company.strengths || '-'} />
            <InfoRow label="得意分野" value={company.specialties || '-'} />
            <InfoRow label="本人確認" value={IDENTITY_STATUS_LABELS[company.identityVerificationStatus] ?? company.identityVerificationStatus} />
            <InfoRow label="反社チェック" value={ANTI_SOCIAL_STATUS_LABELS[company.antiSocialCheckStatus] ?? company.antiSocialCheckStatus} />
          </dl>

          {company.rejectionReason && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm font-medium text-red-800">差し戻し理由:</p>
              <p className="text-sm text-red-700 mt-1">{company.rejectionReason}</p>
            </div>
          )}
        </div>
      </div>

      {/* Photos */}
      {(company.logoUrl || company.photoUrls.length > 0) && (
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">画像</h2>
          <div className="flex flex-wrap gap-4">
            {company.logoUrl && (
              <div className="relative w-24 h-24 rounded-lg overflow-hidden border border-stone-200">
                <Image src={company.logoUrl} alt="ロゴ" fill className="object-cover" />
              </div>
            )}
            {company.photoUrls.map((url, i) => (
              <div
                key={i}
                className="relative w-24 h-24 rounded-lg overflow-hidden border border-stone-200"
              >
                <Image src={url} alt={`写真 ${i + 1}`} fill className="object-cover" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
        <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">操作</h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          {company.status === 'provisional' && (
            <>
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
            </>
          )}
          {(company.status === 'provisional' || company.status === 'active') && (
            <button
              onClick={handleSuspend}
              disabled={actionLoading}
              className="min-h-11 rounded-lg bg-red-600 px-6 py-2 font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              停止する
            </button>
          )}
          {company.status === 'suspended' && (
            <p className="text-stone-500 text-sm">この企業は停止されています。</p>
          )}
        </div>

        <div className="mt-6">
          <AdminCompanyMergePanel
            sourceCompanyId={company.id}
            sourceCompanyStatus={company.status}
            mergedIntoCompanyId={company.mergedIntoCompanyId}
            mergedIntoCompanyName={mergedTarget?.name ?? null}
            mergedAt={company.mergedAt}
            mergeNote={company.mergeNote}
            onMerged={(merge) => {
              showToast(`${merge.targetCompanyName} へ統合しました`, 'success')
              fetchCompany()
            }}
          />
        </div>
      </div>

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
              maxLength={1000}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
            />
            <p className="text-xs text-stone-400 mt-1">{rejectReason.length}/1000</p>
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
                disabled={actionLoading || !rejectReason.trim()}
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
