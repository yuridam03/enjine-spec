'use client'

import { useState } from 'react'

const CATEGORIES = [
  { value: 'harassment', label: '迷惑行為' },
  { value: 'inappropriate', label: '不適切な発言' },
  { value: 'other', label: 'その他' },
] as const

type ReportCategory = (typeof CATEGORIES)[number]['value']

interface ReportToAdminModalProps {
  isOpen: boolean
  onClose: () => void
  chatRoomId: string
  projectTitle: string
}

export function ReportToAdminModal({
  isOpen,
  onClose,
  chatRoomId,
  projectTitle,
}: ReportToAdminModalProps) {
  const [category, setCategory] = useState<ReportCategory>('harassment')
  const [detail, setDetail] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!isOpen) return null

  const handleSubmit = async () => {
    setSubmitting(true)
    try {
      const res = await fetch(`/api/chat-rooms/${chatRoomId}/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, detail }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert(typeof data.error === 'string' ? data.error : '通報の送信に失敗しました')
        return
      }
      setDetail('')
      setCategory('harassment')
      onClose()
      alert('運営へ通報しました。内容を確認のうえ、必要に応じて対応します。')
    } catch {
      alert('通報の送信に失敗しました')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/40 p-4 sm:items-center"
      onClick={() => {
        if (!submitting) onClose()
      }}
    >
      <div
        role="dialog"
        onClick={(e) => e.stopPropagation()}
        aria-modal="true"
        aria-labelledby="report-modal-title"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-xl"
      >
        <div className="border-b border-stone-200 px-4 py-3">
          <h2 id="report-modal-title" className="text-base font-semibold text-stone-900">
            運営へ通報
          </h2>
          <p className="mt-1 text-sm font-medium text-stone-800">案件名：{projectTitle}</p>
          <p className="mt-2 text-xs text-stone-500 leading-relaxed">
            相手側には通知されません。必要に応じて運営が確認します。
          </p>
        </div>
        <div className="space-y-4 px-4 py-4">
          <div>
            <label htmlFor="report-category" className="block text-sm font-medium text-stone-700">
              通報カテゴリ
            </label>
            <select
              id="report-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ReportCategory)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="report-detail" className="block text-sm font-medium text-stone-700">
              詳細
            </label>
            <textarea
              id="report-detail"
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              rows={5}
              placeholder="内容を具体的にご記入ください"
              className="mt-1 w-full resize-y rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
              maxLength={8000}
            />
          </div>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-stone-200 px-4 py-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-stone-300 px-4 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {submitting ? '送信中...' : '通報をする'}
          </button>
        </div>
      </div>
    </div>
  )
}
