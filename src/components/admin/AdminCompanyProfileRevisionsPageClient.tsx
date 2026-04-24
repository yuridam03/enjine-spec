'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { AdminCompanyProfileRevisionListItem } from '@/lib/admin/company-profile-revisions/data'
import type { CompanyProfileRevisionStatus } from '@/lib/companies/profile-revisions'

const STATUS_TABS: { label: string; value: CompanyProfileRevisionStatus }[] = [
  { label: '承認待ち', value: 'pending_review' },
  { label: '承認済み', value: 'approved' },
  { label: '差し戻し', value: 'rejected' },
]

export default function AdminCompanyProfileRevisionsPageClient({
  initialStatus,
  initialSearch,
  initialRevisions,
  initialNextCursor,
  initialError = null,
}: {
  initialStatus: CompanyProfileRevisionStatus
  initialSearch: string
  initialRevisions: AdminCompanyProfileRevisionListItem[]
  initialNextCursor: string | null
  initialError?: string | null
}) {
  const [status, setStatus] = useState<CompanyProfileRevisionStatus>(initialStatus)
  const [search, setSearch] = useState(initialSearch)
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch)
  const [revisions, setRevisions] = useState(initialRevisions)
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(initialError)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const hasMountedRef = useRef(false)

  useEffect(() => {
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(search)
    }, 300)
    return () => clearTimeout(debounceRef.current)
  }, [search])

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true
      return
    }

    let cancelled = false

    async function fetchRevisions() {
      setLoading(true)
      setNextCursor(null)
      setError(null)

      try {
        const params = new URLSearchParams({ status })
        if (debouncedSearch.trim()) {
          params.set('search', debouncedSearch.trim())
        }

        const response = await fetch(`/api/admin/company-profile-revisions?${params}`)
        if (!response.ok) {
          throw new Error('fetch_failed')
        }

        const data = await response.json()
        if (!cancelled) {
          setRevisions(data.revisions)
          setNextCursor(data.nextCursor)
        }
      } catch {
        if (!cancelled) {
          setError('会社情報修正一覧の取得に失敗しました')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void fetchRevisions()

    return () => {
      cancelled = true
    }
  }, [debouncedSearch, status])

  async function handleLoadMore() {
    if (!nextCursor) return

    setLoadingMore(true)
    setError(null)
    try {
      const params = new URLSearchParams({ status, cursor: nextCursor })
      if (debouncedSearch.trim()) {
        params.set('search', debouncedSearch.trim())
      }

      const response = await fetch(`/api/admin/company-profile-revisions?${params}`)
      if (!response.ok) {
        throw new Error('fetch_failed')
      }

      const data = await response.json()
      setRevisions((current) => [...current, ...data.revisions])
      setNextCursor(data.nextCursor)
    } catch {
      setError('会社情報修正一覧の取得に失敗しました')
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div>
      <h1 className="mb-6 font-serif text-2xl font-bold text-stone-900">会社情報修正</h1>

      <div className="mb-6 flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setStatus(tab.value)
              setNextCursor(null)
            }}
            className={`min-h-11 rounded-t-lg border-b-2 px-4 py-3 text-sm font-medium transition-colors sm:px-6 ${
              status === tab.value
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-stone-500 hover:border-stone-300 hover:text-stone-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mb-6">
        <input
          type="text"
          placeholder="企業名で検索..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full max-w-md rounded-lg border border-stone-300 px-4 py-2 text-sm focus:border-brand-primary focus:ring-2 focus:ring-brand-primary"
        />
      </div>

      {loading ? (
        <div className="py-12 text-center text-stone-500">読み込み中...</div>
      ) : error ? (
        <div className="py-12 text-center text-red-500">{error}</div>
      ) : revisions.length === 0 ? (
        <div className="py-12 text-center text-stone-500">対象の会社情報修正はありません</div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[52rem]">
              <thead className="border-b border-stone-200 bg-stone-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    企業名
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    変更項目
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    申請者
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    申請日時
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    状態
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {revisions.map((revision) => (
                  <tr key={revision.id} className="hover:bg-stone-50">
                    <td className="px-6 py-4">
                      <Link
                        href={`/admin/company-profile-revisions/${revision.id}`}
                        className="font-medium text-brand-primary hover:underline"
                      >
                        {revision.companyName}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-sm text-stone-600">
                      {revision.changedFields.length > 0
                        ? revision.changedFields.join('、')
                        : '-'}
                    </td>
                    <td className="px-6 py-4 text-sm text-stone-600">
                      {revision.requestedByName ?? revision.requestedByUserId}
                    </td>
                    <td className="px-6 py-4 text-sm text-stone-600">
                      {new Date(revision.submittedAt).toLocaleString('ja-JP')}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${
                          revision.status === 'pending_review'
                            ? 'bg-amber-100 text-amber-800'
                            : revision.status === 'approved'
                              ? 'bg-green-100 text-green-800'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {revision.status === 'pending_review'
                          ? '承認待ち'
                          : revision.status === 'approved'
                            ? '承認済み'
                            : '差し戻し'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {nextCursor && (
            <div className="mt-6 text-center">
              <button
                type="button"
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
