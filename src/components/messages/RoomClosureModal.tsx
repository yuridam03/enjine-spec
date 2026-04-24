'use client'

import { useState } from 'react'

interface RoomClosureModalProps {
  isOpen: boolean
  onClose: () => void
  chatRoomId: string
  onRequested: () => void
}

export function RoomClosureModal({ isOpen, onClose, chatRoomId, onRequested }: RoomClosureModalProps) {
  const [submitting, setSubmitting] = useState(false)

  if (!isOpen) return null

  const sendRequest = async () => {
    setSubmitting(true)
    try {
      const res = await fetch(`/api/chat-rooms/${chatRoomId}/closure/request`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert(typeof data.error === 'string' ? data.error : '終了申請の送信に失敗しました')
        return
      }
      onClose()
      onRequested()
      alert('終了申請を送信しました。相手の承認をお待ちください。')
    } catch {
      alert('終了申請の送信に失敗しました')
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
        aria-labelledby="closure-modal-title"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-xl"
      >
        <div className="border-b border-stone-200 px-4 py-3">
          <h2 id="closure-modal-title" className="text-base font-semibold text-stone-900">
            ルームを終了する
          </h2>
        </div>
        <div className="space-y-4 px-4 py-4 text-sm text-stone-700 leading-relaxed">
          <p>
            終了に伴い、このトークルームを介してのメッセージの送受信ができなくなります。
          </p>
          <div>
            <p className="font-medium text-stone-900">終了手順</p>
            <ol className="mt-2 list-decimal pl-5 space-y-1">
              <li>下記の「終了申請を送信する」ボタンをタップして、相手に終了申請</li>
              <li>相手が終了申請を承認したらトークルームが終了</li>
            </ol>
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
            onClick={() => void sendRequest()}
            disabled={submitting}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-primary px-4 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:opacity-50"
          >
            {submitting ? '送信中...' : '終了申請を送信する'}
          </button>
        </div>
      </div>
    </div>
  )
}
