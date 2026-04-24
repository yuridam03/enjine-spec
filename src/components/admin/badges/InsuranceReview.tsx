'use client'

import { useState } from 'react'
import {
  generateVerificationLinks,
  buildInsuranceMetadata,
  INSURANCE_BADGE_DEFAULT_EXPIRES_DAYS,
  INSURANCE_TYPE_LABELS,
} from '@/lib/badges/insurance-service'
import type { InsuranceType, InsuranceMetadata } from '@/lib/badges/insurance-service'

// ── Rejection reason presets ─────────────────────────────────────────────

const REJECTION_PRESETS = [
  '適用事業所として確認できませんでした',
  '証明書が読み取れません。鮮明な画像を再アップロードしてください',
  '加入証明書の有効期限が切れています',
  '申請内容と証明書の記載が一致しません',
]

const ALL_INSURANCE_TYPES: InsuranceType[] = ['pension', 'health', 'workers_comp', 'employment']

// ── Props ────────────────────────────────────────────────────────────────

interface InsuranceReviewProps {
  applicationData: Record<string, unknown>
  companyName: string
  isReviewable: boolean
  onApprove: (metadata: InsuranceMetadata, expiresAt: string, adminNotes: string) => void
  onReject: (reason: string, adminNotes: string) => void
  processing: boolean
}

// ── Component ────────────────────────────────────────────────────────────

export function InsuranceReview({
  applicationData,
  companyName,
  isReviewable,
  onApprove,
  onReject,
  processing,
}: InsuranceReviewProps) {
  const verificationType = (applicationData.verificationType as string) ?? 'corporate'
  const isCorporate = verificationType === 'corporate'
  const isSoleProprietor = verificationType === 'sole_proprietor'

  // ── Verification links (corporate only) ─────────────────────
  const verificationLinks = isCorporate ? generateVerificationLinks(applicationData) : []

  // ── Checklist state ─────────────────────────────────────────
  const corporateChecklist = [
    { key: 'pensionHealth', label: '厚生年金保険・健康保険に適用事業所として登録されている' },
    { key: 'laborInsurance', label: '労働保険に適用事業場として登録されている' },
    { key: 'nameMatch', label: '事業所名・所在地が申請内容と一致する' },
  ]
  const soleProprietorChecklist = [
    { key: 'numberMatch', label: '加入証明書に記載の保険番号が申請フォームの番号と一致する' },
    { key: 'periodValid', label: '加入期間が有効期限内である' },
    { key: 'orgName', label: '特別加入団体名が記載されている' },
    { key: 'readable', label: '証明書が鮮明で読み取り可能である' },
  ]
  const checklistItems = isCorporate ? corporateChecklist : soleProprietorChecklist

  const [checklist, setChecklist] = useState<Record<string, boolean>>({})

  // ── Approval fields ─────────────────────────────────────────
  const [verifiedInsuranceTypes, setVerifiedInsuranceTypes] = useState<InsuranceType[]>(
    isSoleProprietor ? ['workers_comp'] : [],
  )
  const [pensionApplicationDate, setPensionApplicationDate] = useState('')
  const [coveragePeriodStart, setCoveragePeriodStart] = useState('')
  const [coveragePeriodEnd, setCoveragePeriodEnd] = useState('')
  const [adminNotes, setAdminNotes] = useState('')
  const [approveErrors, setApproveErrors] = useState<string[]>([])

  // ── Rejection state ─────────────────────────────────────────
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')

  // ── Helpers ─────────────────────────────────────────────────
  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text)
    } catch { /* ignore */ }
  }

  function toggleInsuranceType(type: InsuranceType) {
    if (isSoleProprietor) return // sole_proprietor is always workers_comp only
    setVerifiedInsuranceTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    )
  }

  // ── Approve handler ─────────────────────────────────────────
  function handleApprove() {
    const errors: string[] = []
    if (verifiedInsuranceTypes.length === 0) errors.push('確認した保険種別を1つ以上選択してください')
    if (isSoleProprietor && !coveragePeriodStart) errors.push('保険期間開始日を入力してください')
    if (isSoleProprietor && !coveragePeriodEnd) errors.push('保険期間終了日を入力してください')
    const allChecked = checklistItems.every((item) => checklist[item.key])
    if (!allChecked) errors.push('照合チェックリストを全て完了してください')

    if (errors.length > 0) {
      setApproveErrors(errors)
      return
    }

    const formDataForMetadata: Record<string, unknown> = {
      ...applicationData,
      ...(isSoleProprietor && {
        coveragePeriodStart,
        coveragePeriodEnd,
      }),
    }

    const metadata = buildInsuranceMetadata(
      formDataForMetadata,
      verificationType as 'corporate' | 'sole_proprietor',
      verifiedInsuranceTypes,
    )

    if (pensionApplicationDate) {
      metadata.pensionApplicationDate = pensionApplicationDate
    }

    // Calculate expiresAt
    let expiresAt: string
    if (isSoleProprietor && coveragePeriodEnd) {
      expiresAt = coveragePeriodEnd
    } else {
      const d = new Date()
      d.setDate(d.getDate() + INSURANCE_BADGE_DEFAULT_EXPIRES_DAYS)
      expiresAt = d.toISOString().split('T')[0]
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
      {/* ── 申請情報 ── */}
      <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
        <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
          保険加入バッジ情報
        </h2>

        <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-purple-100 text-purple-800">
              {isCorporate ? '法人' : '一人親方'}
            </span>
            <span className="text-sm text-stone-600">
              {isCorporate ? '政府検索で照合' : '証明書目視'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-stone-500">申請企業名</p>
            <p className="text-stone-900 font-medium">{companyName}</p>
          </div>

          {isCorporate && (
            <>
              {applicationData.corporateNumber && (
                <div>
                  <p className="text-stone-500">法人番号</p>
                  <div className="flex items-center gap-2">
                    <p className="text-stone-900 font-medium font-mono">
                      {String(applicationData.corporateNumber)}
                    </p>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(String(applicationData.corporateNumber))}
                      className="px-2 py-0.5 text-xs bg-white border border-stone-300 rounded hover:bg-stone-50"
                    >
                      コピー
                    </button>
                  </div>
                </div>
              )}
              {applicationData.businessName && (
                <div>
                  <p className="text-stone-500">事業所名称</p>
                  <div className="flex items-center gap-2">
                    <p className="text-stone-900 font-medium">{String(applicationData.businessName)}</p>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(String(applicationData.businessName))}
                      className="px-2 py-0.5 text-xs bg-white border border-stone-300 rounded hover:bg-stone-50"
                    >
                      コピー
                    </button>
                  </div>
                </div>
              )}
              {applicationData.businessAddress && (
                <div>
                  <p className="text-stone-500">事業所所在地</p>
                  <p className="text-stone-900">{String(applicationData.businessAddress)}</p>
                </div>
              )}
              {applicationData.pensionNumber && (
                <div>
                  <p className="text-stone-500">厚生年金 事業所整理記号</p>
                  <p className="text-stone-900">{String(applicationData.pensionNumber)}</p>
                </div>
              )}
              {applicationData.laborInsuranceNumber && (
                <div>
                  <p className="text-stone-500">労働保険番号</p>
                  <p className="text-stone-900">{String(applicationData.laborInsuranceNumber)}</p>
                </div>
              )}
            </>
          )}

          {isSoleProprietor && (
            <>
              {applicationData.organizationName && (
                <div>
                  <p className="text-stone-500">特別加入団体名</p>
                  <p className="text-stone-900 font-medium">{String(applicationData.organizationName)}</p>
                </div>
              )}
              {applicationData.insuranceNumber && (
                <div>
                  <p className="text-stone-500">労災保険番号</p>
                  <p className="text-stone-900 font-medium">{String(applicationData.insuranceNumber)}</p>
                </div>
              )}
              {applicationData.coveragePeriod && (
                <div>
                  <p className="text-stone-500">加入期間</p>
                  <p className="text-stone-900">{String(applicationData.coveragePeriod)}</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── 政府検索リンク（法人のみ） ── */}
      {isCorporate && isReviewable && (
        <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
            政府検索システムで照合
          </h2>

          <div className="space-y-3">
            {verificationLinks.map((link) => (
              <div key={link.url} className="flex items-start gap-3">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex-shrink-0"
                >
                  {link.label.split('（')[0]}
                </a>
                <div className="text-xs text-stone-500 pt-1">
                  <p>{link.description}</p>
                  <p className="text-stone-400 mt-0.5">
                    対象: {link.targetInsuranceTypes.map((t) => INSURANCE_TYPE_LABELS[t]).join('・')}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <p className="text-xs text-stone-400">
            各サイトを開き、法人番号または事業所名で検索してください。
            年金機構・厚労省サイトはURLパラメータでのプリセットに対応していないため、
            上記のコピーボタンをご利用ください。
          </p>
        </div>
      )}

      {/* ── 照合チェックリスト ── */}
      {isReviewable && (
        <div className="bg-white border border-stone-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-stone-700 border-b border-stone-200 pb-2">
            照合チェックリスト
          </h2>

          <div className="space-y-2">
            {checklistItems.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={checklist[key] ?? false}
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

          {/* 確認した保険種別 */}
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-2">
              確認した保険種別 <span className="text-red-500">*</span>
            </label>
            {isSoleProprietor ? (
              <div className="text-sm text-stone-600">
                <span className="px-2 py-0.5 text-xs bg-purple-100 text-purple-800 rounded-full">
                  {INSURANCE_TYPE_LABELS.workers_comp}
                </span>
                <span className="ml-2 text-xs text-stone-400">（一人親方は労災保険のみ）</span>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {ALL_INSURANCE_TYPES.map((type) => {
                  const isSelected = verifiedInsuranceTypes.includes(type)
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => toggleInsuranceType(type)}
                      className={`px-3 py-1 text-xs rounded-full border transition-colors ${
                        isSelected
                          ? 'bg-brand-primary text-white border-brand-primary'
                          : 'bg-white text-stone-600 border-stone-300 hover:border-brand-primary'
                      }`}
                    >
                      {INSURANCE_TYPE_LABELS[type]}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* 法人: 厚生年金適用年月日 */}
          {isCorporate && (
            <div>
              <label htmlFor="pensionAppDate" className="block text-sm font-medium text-stone-700 mb-1">
                厚生年金 適用年月日（任意）
              </label>
              <input
                id="pensionAppDate"
                type="date"
                value={pensionApplicationDate}
                onChange={(e) => setPensionApplicationDate(e.target.value)}
                className="w-48 px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
              />
              <p className="text-xs text-stone-400 mt-1">年金機構の検索結果に記載の適用年月日</p>
            </div>
          )}

          {/* 一人親方: 保険期間 */}
          {isSoleProprietor && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="coverageStart" className="block text-sm font-medium text-stone-700 mb-1">
                  保険期間開始日 <span className="text-red-500">*</span>
                </label>
                <input
                  id="coverageStart"
                  type="date"
                  value={coveragePeriodStart}
                  onChange={(e) => setCoveragePeriodStart(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
                />
              </div>
              <div>
                <label htmlFor="coverageEnd" className="block text-sm font-medium text-stone-700 mb-1">
                  保険期間終了日 <span className="text-red-500">*</span>
                </label>
                <input
                  id="coverageEnd"
                  type="date"
                  value={coveragePeriodEnd}
                  onChange={(e) => setCoveragePeriodEnd(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
                />
                <p className="text-xs text-stone-400 mt-1">この日付がバッジの有効期限になります</p>
              </div>
            </div>
          )}

          {/* 審査メモ */}
          <div>
            <label htmlFor="insAdminNotes" className="block text-sm font-medium text-stone-700 mb-1">
              審査メモ（任意）
            </label>
            <textarea
              id="insAdminNotes"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="照合結果の記録用..."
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
            <h2 className="text-lg font-bold text-stone-900 mb-2">保険加入バッジの差し戻し</h2>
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
