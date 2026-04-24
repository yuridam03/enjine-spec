'use client'

import { useState, useEffect } from 'react'

interface Member {
  id: string
  displayName: string
  jobCategory: string | null
}

interface ApplyFormProps {
  projectId: string
  companyId: string
  onSuccess?: (status: string) => void
  showTitle?: boolean
}

export function ApplyForm({
  projectId,
  companyId,
  onSuccess,
  showTitle = true,
}: ApplyFormProps) {
  const [members, setMembers] = useState<Member[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    async function fetchMembers() {
      try {
        const res = await fetch(`/api/companies/${companyId}/members`)
        if (!res.ok) throw new Error('Failed to fetch members')
        const data = await res.json()
        setMembers(data.members)
      } catch {
        setError('メンバー情報の取得に失敗しました')
      } finally {
        setLoading(false)
      }
    }
    fetchMembers()
  }, [companyId])

  const toggleMember = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleSubmit = async () => {
    if (selectedIds.size === 0) {
      setError('対応ユーザーを1名以上選択してください')
      return
    }
    if (message.length > 2000) {
      setError('応募メッセージは2000文字以下にしてください')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          assignedUserIds: Array.from(selectedIds),
          ...(message.trim() ? { message: message.trim() } : {}),
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'メッセージ送信に失敗しました')
      }

      const data = await res.json()
      onSuccess?.(data.application.status)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'メッセージ送信に失敗しました')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-stone-200">
      {showTitle && (
        <h2 className="mb-4 text-lg font-bold text-stone-900">この案件にメッセージを送る</h2>
      )}

      <p className="mb-3 text-sm text-stone-600">対応可能なユーザーを選択してください</p>

      {loading ? (
        <div className="py-8 text-center text-stone-500">読み込み中...</div>
      ) : members.length === 0 ? (
        <div className="py-8 text-center text-stone-500">所属メンバーが見つかりません</div>
      ) : (
        <div className="max-h-60 overflow-y-auto rounded-lg border">
          {members.map((member) => (
            <label
              key={member.id}
              className="flex cursor-pointer items-center gap-3 border-b p-3 last:border-b-0 hover:bg-stone-50"
            >
              <input
                type="checkbox"
                checked={selectedIds.has(member.id)}
                onChange={() => toggleMember(member.id)}
                className="h-4 w-4 rounded border-stone-300"
              />
              <div className="min-w-0 flex-1">
                <div className="font-medium">{member.displayName}</div>
                {member.jobCategory && (
                  <div className="text-sm text-stone-500">{member.jobCategory}</div>
                )}
              </div>
            </label>
          ))}
        </div>
      )}

      <div className="mt-4">
        <label htmlFor="apply-message" className="mb-1 block text-sm font-medium text-stone-700">
          応募メッセージ（任意）
        </label>
        <textarea
          id="apply-message"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value)
            setError(null)
          }}
          maxLength={2000}
          rows={4}
          placeholder="掲載企業へのメッセージ（任意、2000文字以内）"
          className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
        />
        <p className="mt-1 text-xs text-stone-500">{message.length} / 2000</p>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      <div className="mt-4">
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={submitting || selectedIds.size === 0}
          className="w-full rounded-lg bg-brand-primary px-4 py-3 font-bold text-white hover:bg-brand-primary-hover disabled:bg-stone-300 disabled:cursor-not-allowed transition-colors"
        >
          {submitting ? '送信中...' : 'メッセージを送信する'}
        </button>
      </div>
    </div>
  )
}
