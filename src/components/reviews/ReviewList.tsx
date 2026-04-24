'use client'

import { useState, useEffect } from 'react'
import Image from 'next/image'
import { StarRating } from './StarRating'
import { StarIcon } from '@/components/ui/icons'
import { formatRelativeTime } from '@/lib/notifications/helpers'
import type { ReviewListItemResponse } from '@/lib/reviews/helpers'

interface ReviewListProps {
  companyId: string
}

interface ReviewsData {
  reviews: ReviewListItemResponse[]
  nextCursor: string | null
  averageRating: number
  totalReviewCount: number
}

export function ReviewList({ companyId }: ReviewListProps) {
  const [reviews, setReviews] = useState<ReviewListItemResponse[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [averageRating, setAverageRating] = useState(0)
  const [totalReviewCount, setTotalReviewCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)

  useEffect(() => {
    setReviews([])
    setNextCursor(null)
    setAverageRating(0)
    setTotalReviewCount(0)
    setLoading(true)

    const fetchReviews = async () => {
      try {
        const res = await fetch(`/api/companies/${companyId}/reviews?limit=5`)
        if (!res.ok) {
          setLoading(false)
          return
        }
        const data: ReviewsData = await res.json()
        setReviews(data.reviews)
        setNextCursor(data.nextCursor)
        setAverageRating(data.averageRating)
        setTotalReviewCount(data.totalReviewCount)
      } catch {
        // Silent failure
      } finally {
        setLoading(false)
      }
    }
    fetchReviews()
  }, [companyId])

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)

    try {
      const res = await fetch(`/api/companies/${companyId}/reviews?limit=5&cursor=${encodeURIComponent(nextCursor)}`)
      if (!res.ok) return
      const data: ReviewsData = await res.json()
      setReviews((prev) => [...prev, ...data.reviews])
      setNextCursor(data.nextCursor)
      setAverageRating(data.averageRating)
      setTotalReviewCount(data.totalReviewCount)
    } catch {
      // Silent failure
    } finally {
      setLoadingMore(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-stone-200 bg-white p-4 mt-4">
        <div className="animate-pulse space-y-3">
          <div className="h-5 w-24 bg-stone-200 rounded" />
          <div className="h-16 bg-stone-200 rounded" />
          <div className="h-16 bg-stone-200 rounded" />
        </div>
      </div>
    )
  }

  if (totalReviewCount === 0 && reviews.length === 0) {
    return (
      <div className="rounded-lg border border-stone-200 bg-white p-4 mt-4">
        <h3 className="text-base font-semibold text-stone-900 mb-2">レビュー</h3>
        <p className="text-sm text-stone-500">まだレビューはありません</p>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4 mt-4">
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <h3 className="text-base font-semibold text-stone-900">レビュー</h3>
        <span className="text-sm text-stone-600">
          <StarIcon filled className="w-4 h-4 inline text-yellow-400" />{averageRating.toFixed(1)}（{totalReviewCount}件）
        </span>
      </div>

      {/* Review cards */}
      <div className="space-y-3">
        {reviews.map((review) => (
          <div key={review.id} className="border-t border-stone-100 pt-3 first:border-t-0 first:pt-0">
            <div className="flex items-start gap-2.5">
              {/* Avatar */}
              {review.reviewerCompanyLogoUrl ? (
                <Image
                  src={review.reviewerCompanyLogoUrl}
                  alt={`${review.reviewerCompanyName} ロゴ`}
                  width={32}
                  height={32}
                  className="h-8 w-8 rounded-full object-cover shrink-0"
                  unoptimized
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-stone-200 flex items-center justify-center shrink-0">
                  <span className="text-xs font-semibold text-stone-600">
                    {[...review.reviewerCompanyName][0]}
                  </span>
                </div>
              )}

              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-stone-900">{review.reviewerCompanyName}</p>
                <StarRating value={review.rating} readonly size="sm" />
                {review.comment && (
                  <p className="text-sm text-stone-700 mt-1">{review.comment}</p>
                )}
                <div className="flex items-center gap-2 mt-1">
                  <p className="text-xs text-stone-500">{review.projectTitle}</p>
                  <span className="text-xs text-stone-400">・</span>
                  <p className="text-xs text-stone-400">{formatRelativeTime(new Date(review.createdAt))}</p>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Load more */}
      {nextCursor && (
        <button
          type="button"
          onClick={handleLoadMore}
          disabled={loadingMore}
          className="mt-3 w-full rounded-lg border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50 transition-colors disabled:opacity-50"
        >
          {loadingMore ? '読み込み中...' : 'もっと見る'}
        </button>
      )}
    </div>
  )
}
