'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { JobPostingStatus } from '@/types/domain'
import type {
  JobPostingCounts,
  JobPostingStatusFilter,
} from '@/lib/admin/job-postings/list'
import type { AdminJobPostingListItem } from '@/lib/admin/job-postings/helpers'

const STATUS_TABS: {
  label: string
  value: JobPostingStatusFilter
  countKey?: keyof JobPostingCounts
}[] = [
  { label: '審査中', value: 'under_review', countKey: 'underReview' },
  { label: '公開中', value: 'published', countKey: 'published' },
  { label: '差し戻し', value: 'rejected', countKey: 'rejected' },
  { label: '掲載終了', value: 'closed', countKey: 'closed' },
  { label: '全て', value: 'all', countKey: 'total' },
]

const STATUS_BADGE: Record<JobPostingStatus, { text: string; className: string }> = {
  under_review: { text: '審査中', className: 'bg-amber-100 text-amber-800' },
  published: { text: '公開中', className: 'bg-green-100 text-green-800' },
  rejected: { text: '差し戻し', className: 'bg-red-100 text-red-800' },
  closed: { text: '掲載終了', className: 'bg-stone-100 text-stone-800' },
  draft: { text: '下書き', className: 'bg-brand-primary-light text-brand-primary' },
}

const JOB_TYPE_LABELS: Record<string, string> = {
  full_time: '正社員',
  contract: '契約社員',
  dispatch: '派遣社員',
  part_time: 'パート・アルバイト',
  freelance: '業務委託',
}

export default function AdminJobPostingsPageClient({
  initialStatus,
  initialQuery,
  initialJobPostings,
  initialCounts,
  initialNextCursor,
  initialError = null,
}: {
  initialStatus: JobPostingStatusFilter
  initialQuery: string
  initialJobPostings: AdminJobPostingListItem[]
  initialCounts: JobPostingCounts
  initialNextCursor: string | null
  initialError?: string | null
}) {
  const [status, setStatus] = useState<JobPostingStatusFilter>(initialStatus)
  const [query, setQuery] = useState(initialQuery)
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery)
  const [jobPostings, setJobPostings] = useState(initialJobPostings)
  const [counts, setCounts] = useState<JobPostingCounts>(initialCounts)
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(initialError)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const hasMountedRef = useRef(false)

  useEffect(() => {
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(query)
    }, 300)
    return () => clearTimeout(debounceRef.current)
  }, [query])

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true
      return
    }

    let cancelled = false

    async function fetchJobPostings() {
      setLoading(true)
      setNextCursor(null)
      setError(null)
      try {
        const params = new URLSearchParams({ status })
        if (debouncedQuery.trim()) params.set('query', debouncedQuery.trim())
        const res = await fetch(`/api/admin/job-postings?${params}`)
        if (!res.ok) throw new Error('Failed to fetch job postings')
        const data = await res.json()
        if (cancelled) return
        setJobPostings(data.jobPostings)
        setCounts(data.counts)
        setNextCursor(data.nextCursor)
      } catch {
        if (!cancelled) {
          setError('求人一覧の取得に失敗しました')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void fetchJobPostings()

    return () => {
      cancelled = true
    }
  }, [debouncedQuery, status])

  async function handleLoadMore() {
    if (!nextCursor) return
    setLoadingMore(true)
    setError(null)
    try {
      const params = new URLSearchParams({ status })
      if (debouncedQuery.trim()) params.set('query', debouncedQuery.trim())
      params.set('cursor', nextCursor)
      const res = await fetch(`/api/admin/job-postings?${params}`)
      if (!res.ok) throw new Error('Failed to fetch job postings')
      const data = await res.json()
      setJobPostings((current) => [...current, ...data.jobPostings])
      setCounts(data.counts)
      setNextCursor(data.nextCursor)
    } catch {
      setError('求人一覧の取得に失敗しました')
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-serif text-2xl font-bold text-stone-900">求人管理</h1>
        <Link
          href="/admin/job-postings/new"
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
        >
          代理作成
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setStatus(tab.value)}
            className={`min-h-11 rounded-t-lg border-b-2 px-4 py-3 text-sm font-medium transition-colors sm:px-6 ${
              status === tab.value
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-stone-500 hover:border-stone-300 hover:text-stone-700'
            }`}
          >
            {tab.label}
            {tab.countKey != null && (
              <span
                className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                  status === tab.value
                    ? 'bg-brand-primary-light text-brand-primary'
                    : 'bg-stone-100 text-stone-600'
                }`}
              >
                {counts[tab.countKey]}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="mb-6">
        <input
          type="text"
          placeholder="求人タイトル・企業名で検索..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="w-full max-w-md rounded-lg border border-stone-300 px-4 py-2 text-sm focus:border-brand-primary focus:ring-2 focus:ring-brand-primary"
        />
      </div>

      {loading ? (
        <div className="py-12 text-center text-stone-500">読み込み中...</div>
      ) : error ? (
        <div className="py-12 text-center text-red-500">{error}</div>
      ) : jobPostings.length === 0 ? (
        <div className="py-12 text-center text-stone-500">該当する求人はありません</div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[64rem]">
              <thead className="border-b border-stone-200 bg-stone-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    求人タイトル
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    投稿企業
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    勤務地
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    雇用形態
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    給与
                  </th>
                  {status === 'all' && (
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                      ステータス
                    </th>
                  )}
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    投稿日時
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {jobPostings.map((jobPosting) => {
                  const badge = STATUS_BADGE[jobPosting.status]
                  return (
                    <tr key={jobPosting.id} className="hover:bg-stone-50">
                      <td className="px-6 py-4">
                        <Link
                          href={`/admin/job-postings/${jobPosting.id}`}
                          className="font-medium text-brand-primary hover:underline"
                        >
                          {jobPosting.title}
                        </Link>
                      </td>
                      <td className="px-6 py-4 text-sm text-stone-600">
                        {jobPosting.companyName}
                      </td>
                      <td className="px-6 py-4 text-sm text-stone-600">
                        {jobPosting.state}
                        {jobPosting.city}
                      </td>
                      <td className="px-6 py-4 text-sm text-stone-600">
                        {JOB_TYPE_LABELS[jobPosting.jobType] ?? jobPosting.jobType}
                      </td>
                      <td className="px-6 py-4 text-sm text-stone-600">{jobPosting.salary}</td>
                      {status === 'all' && (
                        <td className="px-6 py-4">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${badge.className}`}
                          >
                            {badge.text}
                          </span>
                        </td>
                      )}
                      <td className="px-6 py-4 text-sm text-stone-600">
                        {new Date(jobPosting.createdAt).toLocaleDateString('ja-JP')}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {nextCursor && (
            <div className="mt-6 text-center">
              <button
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="min-h-11 rounded-lg border border-stone-300 bg-white px-6 py-2 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                {loadingMore ? '読み込み中...' : 'さらに読み込む'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
