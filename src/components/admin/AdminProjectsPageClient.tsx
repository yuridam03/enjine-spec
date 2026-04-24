'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { ProjectStatus } from '@/types/domain'
import type {
  ProjectCounts,
  ProjectStatusFilter,
} from '@/lib/admin/projects/list'
import type { AdminProjectListItem } from '@/lib/admin/projects/helpers'

const STATUS_TABS: { label: string; value: ProjectStatusFilter; countKey?: keyof ProjectCounts }[] = [
  { label: '審査中', value: 'under_review', countKey: 'underReview' },
  { label: '公開中', value: 'published', countKey: 'published' },
  { label: '差し戻し', value: 'rejected', countKey: 'rejected' },
  { label: '全て', value: 'all', countKey: 'total' },
]

const STATUS_BADGE: Record<ProjectStatus, { text: string; className: string }> = {
  under_review: { text: '審査中', className: 'bg-amber-100 text-amber-800' },
  published: { text: '公開中', className: 'bg-green-100 text-green-800' },
  rejected: { text: '差し戻し', className: 'bg-red-100 text-red-800' },
  closed: { text: '終了', className: 'bg-stone-100 text-stone-800' },
  draft: { text: '下書き', className: 'bg-brand-primary-light text-brand-primary' },
}

export default function AdminProjectsPageClient({
  initialStatus,
  initialQuery,
  initialProjects,
  initialCounts,
  initialNextCursor,
  initialError = null,
}: {
  initialStatus: ProjectStatusFilter
  initialQuery: string
  initialProjects: AdminProjectListItem[]
  initialCounts: ProjectCounts
  initialNextCursor: string | null
  initialError?: string | null
}) {
  const [status, setStatus] = useState<ProjectStatusFilter>(initialStatus)
  const [query, setQuery] = useState(initialQuery)
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery)
  const [projects, setProjects] = useState(initialProjects)
  const [counts, setCounts] = useState<ProjectCounts>(initialCounts)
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

    async function fetchProjects(cursor?: string) {
      if (!cursor) {
        setLoading(true)
        setNextCursor(null)
      } else {
        setLoadingMore(true)
      }
      setError(null)
      try {
        const params = new URLSearchParams({ status })
        if (debouncedQuery.trim()) params.set('query', debouncedQuery.trim())
        if (cursor) params.set('cursor', cursor)
        const res = await fetch(`/api/admin/projects?${params}`)
        if (!res.ok) throw new Error('Failed to fetch projects')
        const data = await res.json()
        if (cancelled) return
        setProjects((current) => (cursor ? [...current, ...data.projects] : data.projects))
        setCounts(data.counts)
        setNextCursor(data.nextCursor)
      } catch {
        if (!cancelled) {
          setError('案件一覧の取得に失敗しました')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    }

    void fetchProjects()

    return () => {
      cancelled = true
    }
  }, [debouncedQuery, status])

  function handleTabChange(nextStatus: ProjectStatusFilter) {
    setStatus(nextStatus)
    setNextCursor(null)
  }

  async function handleLoadMore() {
    if (!nextCursor) return
    setLoadingMore(true)
    setError(null)
    try {
      const params = new URLSearchParams({ status })
      if (debouncedQuery.trim()) params.set('query', debouncedQuery.trim())
      params.set('cursor', nextCursor)
      const res = await fetch(`/api/admin/projects?${params}`)
      if (!res.ok) throw new Error('Failed to fetch projects')
      const data = await res.json()
      setProjects((current) => [...current, ...data.projects])
      setCounts(data.counts)
      setNextCursor(data.nextCursor)
    } catch {
      setError('案件一覧の取得に失敗しました')
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-serif text-2xl font-bold text-stone-900">案件管理</h1>
        <Link
          href="/admin/projects/new"
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
        >
          代理作成
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => handleTabChange(tab.value)}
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
          placeholder="案件名・企業名で検索..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="w-full max-w-md rounded-lg border border-stone-300 px-4 py-2 text-sm focus:border-brand-primary focus:ring-2 focus:ring-brand-primary"
        />
      </div>

      {loading ? (
        <div className="py-12 text-center text-stone-500">読み込み中...</div>
      ) : error ? (
        <div className="py-12 text-center text-red-500">{error}</div>
      ) : projects.length === 0 ? (
        <div className="py-12 text-center text-stone-500">該当する案件はありません</div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[56rem]">
              <thead className="border-b border-stone-200 bg-stone-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    案件名
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    投稿企業
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    所在地
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    作業期間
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
                {projects.map((project) => {
                  const badge = STATUS_BADGE[project.status]
                  return (
                    <tr key={project.id} className="hover:bg-stone-50">
                      <td className="px-6 py-4">
                        <Link
                          href={`/admin/projects/${project.id}`}
                          className="font-medium text-brand-primary hover:underline"
                        >
                          {project.title}
                        </Link>
                      </td>
                      <td className="px-6 py-4 text-sm text-stone-600">{project.companyName}</td>
                      <td className="px-6 py-4 text-sm text-stone-600">{project.location}</td>
                      <td className="px-6 py-4 text-sm text-stone-600">
                        {project.startDate} 〜 {project.endDate}
                      </td>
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
                        {new Date(project.createdAt).toLocaleDateString('ja-JP')}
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
