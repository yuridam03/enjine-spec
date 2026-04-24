'use client'

import { useState } from 'react'
import { StarRating } from './StarRating'

interface ReviewFormProps {
  projectId: string
  eligibleTargets: { id: string; name: string }[]
  onSuccess: () => void
}

export function ReviewForm({ projectId, eligibleTargets, onSuccess }: ReviewFormProps) {
  const [targetCompanyId, setTargetCompanyId] = useState(
    eligibleTargets.length === 1 ? eligibleTargets[0].id : ''
  )
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const commentLength = [...comment].length
  const isCommentTooLong = commentLength > 1000
  const canSubmit = rating > 0 && targetCompanyId && !submitting && !isCommentTooLong

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    setError(null)

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          targetCompanyId,
          rating,
          comment: comment.trim() || null,
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        setError(data.error || 'レビューの投稿に失敗しました')
        return
      }

      onSuccess()
    } catch {
      setError('レビューの投稿に失敗しました')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Target company selection */}
      {eligibleTargets.length >= 2 && (
        <div>
          <p className="text-sm font-medium text-stone-700 mb-2">レビュー対象企業</p>
          <div className="space-y-2">
            {eligibleTargets.map((target) => (
              <label key={target.id} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="targetCompany"
                  value={target.id}
                  checked={targetCompanyId === target.id}
                  onChange={() => setTargetCompanyId(target.id)}
                  className="text-brand-primary"
                />
                <span className="text-sm text-stone-900">{target.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Star rating */}
      <div>
        <p className="text-sm font-medium text-stone-700 mb-1">評価</p>
        <StarRating value={rating} onChange={setRating} size="lg" />
        {rating === 0 && (
          <p className="text-xs text-stone-500 mt-1">評価を選択してください</p>
        )}
      </div>

      {/* Comment */}
      <div>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="取引の感想やコメントを入力してください（任意）"
          rows={4}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
        />
        <p className={`text-xs text-right mt-0.5 ${isCommentTooLong ? 'text-red-600' : 'text-stone-500'}`}>
          {commentLength} / 1000
        </p>
      </div>

      {/* Error */}
      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}

      {/* Submit */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!canSubmit}
        className="w-full rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-primary-hover disabled:bg-stone-300 disabled:cursor-not-allowed"
      >
        {submitting ? '送信中...' : 'レビューを投稿する'}
      </button>
    </div>
  )
}
