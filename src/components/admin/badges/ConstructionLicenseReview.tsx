'use client'

import { useState, useMemo } from 'react'
import {
  AUTHORITY_CODES,
  LICENSE_TYPE_CATEGORIES,
  formatLicenseDisplay,
} from '@/lib/badges/construction-license'
import type { ConstructionLicenseApplicationData, ConstructionLicenseMetadata } from '@/types/domain'

// ── MLIT Search URL ──────────────────────────────────
const MLIT_SEARCH_URL = 'https://etsuran2.mlit.go.jp/TAKKEN/kensetuKensaku.do'

// ── Rejection reason presets ─────────────────────────
const REJECTION_PRESETS = [
  '許可番号が見つかりません',
  '企業名が一致しません',
  '許可が失効しています',
  '許可証画像の提出が必要です',
]

interface ConstructionLicenseReviewProps {
  applicationData: Record<string, unknown>
  companyName: string
  companyId: string
  isReviewable: boolean
  onApprove: (metadata: ConstructionLicenseMetadata, expiresAt: string, adminNotes: string) => void
  onReject: (reason: string, adminNotes: string) => void
  processing: boolean
  /** Other companies that have same license number verified */
  duplicateWarnings?: Array<{ companyId: string; companyName: string }>
}

export function ConstructionLicenseReview({
  applicationData,
  companyName,
  isReviewable,
  onApprove,
  onReject,
  processing,
  duplicateWarnings,
}: ConstructionLicenseReviewProps) {
  // ── Parse application data ─────────────────────────
  const appData = applicationData as unknown as ConstructionLicenseApplicationData
  const authorityName = AUTHORITY_CODES[appData.authorityCode] ?? appData.authorityCode
  const categoryLabel = appData.licenseCategory === 'general' ? '一般建設業' : '特定建設業'

  const licenseDisplay = useMemo(() => {
    try {
      return formatLicenseDisplay(appData)
    } catch {
      return `${authorityName}許可 第${appData.licenseNumber}号`
    }
  }, [appData, authorityName])

  // ── Checklist state ────────────────────────────────
  const [checklist, setChecklist] = useState({
    numberMatch: false,
    nameMatch: false,
    typeMatch: false,
    validExpiry: false,
  })

  // ── Approval fields ────────────────────────────────
  const [verifiedCompanyName, setVerifiedCompanyName] = useState(companyName)
  const [selectedTypes, setSelectedTypes] = useState<string[]>(appData.licensedTypes ?? [])
  const [expiresAt, setExpiresAt] = useState('')
  const [adminNotes, setAdminNotes] = useState('')
  const [approveErrors, setApproveErrors] = useState<string[]>([])

  // ── Rejection state ────────────────────────────────
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')

  // ── Copy helpers ───────────────────────────────────
  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text)
    } catch { /* ignore */ }
  }

  function toggleType(type: string) {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    )
  }

  // ── Approve handler ────────────────────────────────
  function handleApprove() {
    const errors: string[] = []
    if (!verifiedCompanyName.trim()) errors.push('商号を入力してください')
    if (selectedTypes.length === 0) errors.push('業種を1つ以上選択してください')
    if (!expiresAt) errors.push('許可満了日を入力してください')
    if (!Object.values(checklist).every(Boolean)) errors.push('照合チェックリストを全て完了してください')

    if (errors.length > 0) {
      setApproveErrors(errors)
      return
    }

    const metadata: ConstructionLicenseMetadata = {
      authorityCode: appData.authorityCode,
      authorityName,
      licenseCategory: appData.licenseCategory,
      licenseYear: appData.licenseYear,
      licenseNumber: appData.licenseNumber,
      licenseDisplay,
      licensedTypes: selectedTypes,
      verifiedCompanyName: verifiedCompanyName.trim(),
    }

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
      {/* ── 申請された許可情報 ── */}
      <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
        <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
          建設業許可情報
        </h2>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-stone-500 mb-1">許可番号（表示形式）</p>
              <p className="text-base font-bold text-stone-900">{licenseDisplay}</p>
            </div>
            <button
              type="button"
              onClick={() => copyToClipboard(licenseDisplay)}
              className="px-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg hover:bg-stone-50"
            >
              コピー
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-stone-500">許可権者</p>
            <p className="text-stone-900 font-medium">{authorityName}</p>
          </div>
          <div>
            <p className="text-stone-500">許可の種別</p>
            <p className="text-stone-900 font-medium">{categoryLabel}</p>
          </div>
          <div>
            <p className="text-stone-500">年度</p>
            <p className="text-stone-900 font-medium">令和{appData.licenseYear}年</p>
          </div>
          <div>
            <p className="text-stone-500">番号</p>
            <p className="text-stone-900 font-medium">{appData.licenseNumber}</p>
          </div>
        </div>

        <div>
          <p className="text-stone-500 text-sm mb-1">申請業種</p>
          <div className="flex flex-wrap gap-1.5">
            {(appData.licensedTypes ?? []).map((type) => (
              <span key={type} className="px-2 py-0.5 text-xs bg-stone-100 text-stone-700 rounded-full">
                {type}
              </span>
            ))}
          </div>
        </div>

        <div>
          <p className="text-stone-500 text-sm">申請企業名</p>
          <p className="text-stone-900 font-medium text-sm">{companyName}</p>
        </div>
      </div>

      {/* ── 同一許可番号の他社警告 ── */}
      {duplicateWarnings && duplicateWarnings.length > 0 && (
        <div className="bg-red-50 border border-red-300 rounded-lg p-4">
          <p className="text-sm font-semibold text-red-800 mb-1">
            同一許可番号で他社が登録済み
          </p>
          <ul className="text-sm text-red-700 list-disc list-inside">
            {duplicateWarnings.map((w) => (
              <li key={w.companyId}>{w.companyName}</li>
            ))}
          </ul>
        </div>
      )}

      {/* ── MLIT 照合支援 ── */}
      {isReviewable && (
        <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
            MLIT 照合支援
          </h2>

          <div className="flex gap-3">
            <a
              href={MLIT_SEARCH_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              MLIT 検索システムを開く
            </a>
            <button
              type="button"
              onClick={() => copyToClipboard(`${companyName} ${appData.licenseNumber}`)}
              className="px-4 py-2 text-sm bg-white border border-stone-300 rounded-lg hover:bg-stone-50"
            >
              検索条件をコピー
            </button>
          </div>
          <p className="text-xs text-stone-400">
            リンクが開けない場合は直接 etsuran2.mlit.go.jp にアクセスしてください
          </p>

          {/* 照合チェックリスト */}
          <div className="space-y-2 pt-2">
            <p className="text-xs font-semibold text-stone-600">照合チェックリスト</p>
            {[
              { key: 'numberMatch' as const, label: '許可番号が MLIT 検索結果と一致' },
              { key: 'nameMatch' as const, label: '企業名が一致（または商号変更の確認）' },
              { key: 'typeMatch' as const, label: '許可業種が一致' },
              { key: 'validExpiry' as const, label: '許可が有効期限内' },
            ].map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={checklist[key]}
                  onChange={(e) => setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))}
                  className="accent-brand-primary"
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      )}

      {/* ── 承認時の確定入力 ── */}
      {isReviewable && (
        <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
            承認時の確定情報
          </h2>

          {/* 商号 */}
          <div>
            <label htmlFor="verifiedCompanyName" className="block text-sm font-medium text-stone-700 mb-1">
              MLIT 上の商号
            </label>
            <input
              id="verifiedCompanyName"
              type="text"
              value={verifiedCompanyName}
              onChange={(e) => setVerifiedCompanyName(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
            />
            <p className="text-xs text-stone-400 mt-1">申請企業名からプリフィルされています。MLIT で確認した正式商号に補正してください</p>
          </div>

          {/* 確定業種 */}
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-2">
              MLIT 確認済み業種
            </label>
            <div className="border border-stone-200 rounded-lg p-3 max-h-48 overflow-y-auto space-y-3">
              {Object.entries(LICENSE_TYPE_CATEGORIES).map(([category, types]) => (
                <div key={category}>
                  <p className="text-xs font-semibold text-stone-500 mb-1">{category}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {types.map((type) => {
                      const isSelected = selectedTypes.includes(type)
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => toggleType(type)}
                          className={`px-2 py-0.5 text-xs rounded-full border transition-colors ${
                            isSelected
                              ? 'bg-brand-primary text-white border-brand-primary'
                              : 'bg-white text-stone-600 border-stone-300 hover:border-brand-primary'
                          }`}
                        >
                          {type}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-stone-400 mt-1">
              申請値からプリフィルされています。MLIT で確認した業種に補正してください
            </p>
          </div>

          {/* 許可満了日 */}
          <div>
            <label htmlFor="expiresAt" className="block text-sm font-medium text-stone-700 mb-1">
              許可満了日
            </label>
            <input
              id="expiresAt"
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-48 px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
            />
            <p className="text-xs text-stone-400 mt-1">MLIT で確認した許可の満了日を入力してください</p>
          </div>

          {/* 審査メモ */}
          <div>
            <label htmlFor="clAdminNotes" className="block text-sm font-medium text-stone-700 mb-1">
              審査メモ（任意）
            </label>
            <textarea
              id="clAdminNotes"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="照合根拠の記録用..."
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
            <h2 className="text-lg font-bold text-stone-900 mb-2">建設業許可バッジの差し戻し</h2>
            <p className="text-sm text-stone-600 mb-4">
              差し戻し理由を選択または入力してください。企業ユーザーに通知されます。
            </p>

            {/* Presets */}
            <div className="flex flex-wrap gap-2 mb-3">
              {REJECTION_PRESETS.map((preset) => (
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
