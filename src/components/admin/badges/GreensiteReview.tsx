'use client'

import { useState } from 'react'
import {
  GREENSITE_REVIEW_GUIDANCE,
  GREENSITE_REJECTION_PRESETS,
  GREENSITE_BADGE_EXPIRES_DAYS,
  buildGreensiteMetadata,
} from '@/lib/badges/greensite-config'
import type { GreensiteBadgeMetadata } from '@/lib/badges/greensite-config'

// ── Props ────────────────────────────────────────────────────────────────

interface GreensiteReviewProps {
  applicationData: Record<string, unknown>
  companyName: string
  isReviewable: boolean
  onApprove: (metadata: GreensiteBadgeMetadata, expiresAt: string, adminNotes: string) => void
  onReject: (reason: string, adminNotes: string) => void
  processing: boolean
}

// ── Component ────────────────────────────────────────────────────────────

export function GreensiteReview({
  applicationData,
  companyName,
  isReviewable,
  onApprove,
  onReject,
  processing,
}: GreensiteReviewProps) {
  const greensiteCompanyCode = applicationData.greensiteCompanyCode as string | undefined

  // ── Checklist state ───────────────────────────────────────
  const [checklist, setChecklist] = useState<Record<number, boolean>>({})
  const [adminNotes, setAdminNotes] = useState('')
  const [approveErrors, setApproveErrors] = useState<string[]>([])

  // ── Rejection state ───────────────────────────────────────
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')

  // ── Helpers ───────────────────────────────────────────────
  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text)
    } catch { /* ignore */ }
  }

  // ── Approve handler ───────────────────────────────────────
  function handleApprove() {
    const errors: string[] = []
    const allChecked = GREENSITE_REVIEW_GUIDANCE.checkpoints.every((_, i) => checklist[i])
    if (!allChecked) errors.push('審査チェックリストを全て完了してください')

    if (errors.length > 0) {
      setApproveErrors(errors)
      return
    }

    const metadata = buildGreensiteMetadata(applicationData)

    const d = new Date()
    d.setDate(d.getDate() + GREENSITE_BADGE_EXPIRES_DAYS)
    const expiresAt = d.toISOString().split('T')[0]

    if (!confirm('この申請を承認しますか？')) return
    onApprove(metadata, expiresAt, adminNotes.trim())
  }

  function handleReject() {
    const reason = rejectReason.trim()
    if (!reason) return
    onReject(reason, adminNotes.trim())
    setShowRejectModal(false)
    setRejectReason('')
  }

  return (
    <div className="space-y-6">
      {/* ── 申請情報 ── */}
      <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
        <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
          グリーンサイト登録確認バッジ情報
        </h2>

        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-emerald-100 text-emerald-800">
              目視審査
            </span>
            <span className="text-sm text-stone-600">
              登録証PDF/スクリーンショットによる手動確認
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-stone-500">申請企業名</p>
            <p className="text-stone-900 font-medium">{companyName}</p>
          </div>
          {greensiteCompanyCode && (
            <div>
              <p className="text-stone-500">グリーンサイト企業コード</p>
              <div className="flex items-center gap-2">
                <p className="text-stone-900 font-medium font-mono">{greensiteCompanyCode}</p>
                <button
                  type="button"
                  onClick={() => copyToClipboard(greensiteCompanyCode)}
                  className="px-2 py-0.5 text-xs bg-white border border-stone-300 rounded hover:bg-stone-50"
                >
                  コピー
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── 審査チェックリスト ── */}
      {isReviewable && (
        <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
            {GREENSITE_REVIEW_GUIDANCE.title}
          </h2>

          <div className="space-y-2">
            {GREENSITE_REVIEW_GUIDANCE.checkpoints.map((checkpoint, i) => (
              <label key={i} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={checklist[i] ?? false}
                  onChange={(e) =>
                    setChecklist((prev) => ({ ...prev, [i]: e.target.checked }))
                  }
                  className="accent-brand-primary"
                />
                {checkpoint}
              </label>
            ))}
          </div>
        </div>
      )}

      {/* ── 承認時の入力 ── */}
      {isReviewable && (
        <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
            承認時の確定情報
          </h2>

          <div className="text-sm text-stone-600">
            <p>有効期限: 承認日から <strong>365日</strong>（年次更新）</p>
          </div>

          {/* 審査メモ */}
          <div>
            <label htmlFor="greensiteAdminNotes" className="block text-sm font-medium text-stone-700 mb-1">
              審査メモ（任意）
            </label>
            <textarea
              id="greensiteAdminNotes"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="審査結果の記録用..."
              rows={3}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary resize-none"
            />
          </div>

          {/* Approve errors */}
          {approveErrors.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <ul className="text-sm text-red-700 list-disc list-inside">
                {approveErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={handleApprove}
              disabled={processing}
              className="px-6 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              承認する
            </button>
            <button
              type="button"
              onClick={() => setShowRejectModal(true)}
              disabled={processing}
              className="px-6 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
            >
              差し戻す
            </button>
          </div>
        </div>
      )}

      {/* ── Reject Modal ── */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-primary/50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md mx-4">
            <h2 className="text-lg font-bold text-stone-900 mb-2">グリーンサイト登録確認バッジの差し戻し</h2>
            <p className="text-sm text-stone-600 mb-4">
              差し戻し理由を選択または入力してください。企業ユーザーに通知されます。
            </p>

            {/* Presets */}
            <div className="flex flex-wrap gap-2 mb-3">
              {GREENSITE_REJECTION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRejectReason(preset)}
                  className={`px-3 py-1 text-xs rounded-full border transition-colors ${
                    rejectReason === preset
                      ? 'bg-red-100 text-red-800 border-red-300'
                      : 'bg-white text-stone-600 border-stone-300 hover:border-red-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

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
                type="button"
                onClick={() => {
                  setShowRejectModal(false)
                  setRejectReason('')
                }}
                className="px-4 py-2 text-sm text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200"
              >
                キャンセル
              </button>
              <button
                type="button"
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
