'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { CompanyStatus } from '@/types/domain'
import type { AdminCompanyListItem } from '@/lib/admin/companies/list'

const STATUS_TABS: { label: string; value: CompanyStatus }[] = [
  { label: '仮登録', value: 'provisional' },
  { label: '本登録', value: 'active' },
  { label: '停止', value: 'suspended' },
]

export default function AdminCompaniesPageClient({
  initialStatus,
  initialSearch,
  initialCompanies,
  initialNextCursor,
  initialError = null,
}: {
  initialStatus: CompanyStatus
  initialSearch: string
  initialCompanies: AdminCompanyListItem[]
  initialNextCursor: string | null
  initialError?: string | null
}) {
  const [status, setStatus] = useState<CompanyStatus>(initialStatus)
  const [search, setSearch] = useState(initialSearch)
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch)
  const [companies, setCompanies] = useState(initialCompanies)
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

    async function fetchCompanies() {
      setLoading(true)
      setNextCursor(null)
      setError(null)
      try {
        const params = new URLSearchParams({ status })
        if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
        const res = await fetch(`/api/admin/companies?${params}`)
        if (!res.ok) throw new Error('Failed to fetch companies')
        const data = await res.json()
        if (!cancelled) {
          setCompanies(data.companies)
          setNextCursor(data.nextCursor)
        }
      } catch {
        if (!cancelled) {
          setError('企業一覧の取得に失敗しました')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void fetchCompanies()

    return () => {
      cancelled = true
    }
  }, [debouncedSearch, status])

  async function handleLoadMore() {
    if (!nextCursor) return

    setLoadingMore(true)
    setError(null)
    try {
      const params = new URLSearchParams({ status })
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
      params.set('cursor', nextCursor)
      const res = await fetch(`/api/admin/companies?${params}`)
      if (!res.ok) throw new Error('Failed to fetch companies')
      const data = await res.json()
      setCompanies((current) => [...current, ...data.companies])
      setNextCursor(data.nextCursor)
    } catch {
      setError('企業一覧の取得に失敗しました')
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div>
      <h1 className="mb-6 font-serif text-2xl font-bold text-stone-900">企業管理</h1>

      <div className="mb-6 flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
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
      ) : companies.length === 0 ? (
        <div className="py-12 text-center text-stone-500">
          {status === 'provisional' && '仮登録企業はありません'}
          {status === 'active' && '本登録企業はありません'}
          {status === 'suspended' && '停止中の企業はありません'}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[42rem]">
              <thead className="border-b border-stone-200 bg-stone-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    企業名
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    所在地
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                    登録日
                  </th>
                  {status === 'provisional' && (
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase text-stone-500">
                      差し戻し理由
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {companies.map((company) => (
                  <tr key={company.id} className="hover:bg-stone-50">
                    <td className="px-6 py-4">
                      <Link
                        href={`/admin/companies/${company.id}`}
                        className="font-medium text-brand-primary hover:underline"
                      >
                        {company.name}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-sm text-stone-600">{company.address}</td>
                    <td className="px-6 py-4 text-sm text-stone-600">
                      {new Date(company.createdAt).toLocaleDateString('ja-JP')}
                    </td>
                    {status === 'provisional' && (
                      <td className="px-6 py-4 text-sm text-red-600">
                        {company.rejectionReason || '-'}
                      </td>
                    )}
                  </tr>
                ))}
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
