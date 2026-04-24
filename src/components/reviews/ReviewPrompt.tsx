'use client'

import { useState, useEffect } from 'react'
import { StarRating } from './StarRating'
import { ReviewForm } from './ReviewForm'

interface ReviewStatusResponse {
  canReview: boolean
  hasReviewed: boolean
  existingReview: {
    id: string
    targetCompanyId: string
    targetCompanyName: string
    rating: number
    comment: string | null
    createdAt: string
  } | null
  eligibleTargets: { id: string; name: string }[]
  projectStatus: string
}

interface ReviewPromptProps {
  projectId: string
  projectStatus?: string
}

export function ReviewPrompt({ projectId, projectStatus }: ReviewPromptProps) {
  const [status, setStatus] = useState<ReviewStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitted, setSubmitted] = useState(false)

  const fetchStatus = async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}/review-status`)
      if (!res.ok) {
        setStatus(null)
        return
      }
      const data = await res.json()
      setStatus(data)
    } catch {
      setStatus(null)
      // Silent failure
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setSubmitted(false)
    if (projectStatus && projectStatus !== 'closed') {
      setStatus(null)
      setLoading(false)
      return
    }

    setLoading(true)
    void fetchStatus()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, projectStatus])

  if (loading) {
    return (
      <div className="rounded-lg border border-stone-200 bg-white p-4 mt-4">
        <div className="animate-pulse space-y-3">
          <div className="h-5 w-32 bg-stone-200 rounded" />
          <div className="h-8 w-40 bg-stone-200 rounded" />
          <div className="h-20 bg-stone-200 rounded" />
        </div>
      </div>
    )
  }

  if (!status) return null
  if (status.projectStatus !== 'closed') return null
  if (!status.canReview && !status.hasReviewed) return null

  // Show submitted review (after form submission or already reviewed)
  if (submitted || status.hasReviewed) {
    const review = status.existingReview
    if (!review && !submitted) return null

    return (
      <div className="rounded-lg border border-stone-200 bg-white p-4 mt-4">
        <h3 className="text-base font-semibold text-stone-900 mb-3">投稿済みレビュー</h3>
        {review && (
          <div className="space-y-2">
            <p className="text-sm text-stone-600">{review.targetCompanyName}</p>
            <StarRating value={review.rating} readonly size="md" />
            {review.comment && (
              <p className="text-sm text-stone-700">{review.comment}</p>
            )}
          </div>
        )}
        {submitted && !review && (
          <p className="text-sm text-stone-600">レビューを投稿しました。ありがとうございます。</p>
        )}
      </div>
    )
  }

  // Show review form
  if (status.canReview) {
    return (
      <div className="rounded-lg border border-stone-200 bg-white p-4 mt-4">
        <h3 className="text-base font-semibold text-stone-900 mb-3">この取引のレビューを投稿</h3>
        <ReviewForm
          projectId={projectId}
          eligibleTargets={status.eligibleTargets}
          onSuccess={() => {
            setSubmitted(true)
            fetchStatus()
          }}
        />
      </div>
    )
  }

  return null
}
