'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { BADGE_TYPE_LABELS } from '@/lib/badges/helpers'
import type { BadgeApplicationResponse } from '@/lib/badges/helpers'
import type { NewBadgeType } from '@/types/domain'

type TabStatus = 'submitted' | 'under_review' | 'approved' | 'rejected'

const STATUS_TABS: { label: string; value: TabStatus }[] = [
  { label: '未審査', value: 'submitted' },
  { label: '審査中', value: 'under_review' },
  { label: '承認済', value: 'approved' },
  { label: '差し戻し', value: 'rejected' },
]

const STATUS_BADGE: Record<TabStatus, { label: string; className: string }> = {
  submitted: { label: '未審査', className: 'bg-amber-100 text-amber-800' },
  under_review: { label: '審査中', className: 'bg-blue-100 text-blue-800' },
  approved: { label: '承認済', className: 'bg-green-100 text-green-800' },
  rejected: { label: '差し戻し', className: 'bg-red-100 text-red-800' },
}

const BADGE_TYPE_OPTIONS: { value: NewBadgeType; label: string }[] = [
  { value: 'corporate', label: '法人確認済' },
  { value: 'construction_license', label: '建設業許可' },
  { value: 'insurance', label: '保険加入' },
  { value: 'ccus', label: 'CCUS登録' },
  { value: 'greensite', label: 'グリーンサイト' },
]

interface ApplicationListItem extends BadgeApplicationResponse {
  companyName: string
  applicantName: string
}

export default function AdminBadgeApplicationsPage() {
  const [status, setStatus] = useState<TabStatus>('submitted')
  const [badgeType, setBadgeType] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [applications, setApplications] = useState<ApplicationListItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const limit = 20

  const fetchApplications = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ status, page: String(page), limit: String(limit) })
      if (badgeType) params.set('badgeType', badgeType)
      if (search.trim()) params.set('search', search.trim())
      const res = await fetch(`/api/admin/badge-applications?${params}`)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setApplications(data.applications)
      setTotal(data.total)
    } catch {
      setError('バッジ申請一覧の取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [status, badgeType, search, page])

  useEffect(() => {
    fetchApplications()
  }, [fetchApplications])

  // Reset page when filters change
  useEffect(() => {
    setPage(1)
  }, [status, badgeType, search])

  const totalPages = Math.ceil(total / limit)

  return (
    <div>
      <h1 className="font-serif text-2xl font-bold text-stone-900 mb-6">バッジ申請管理</h1>

      {/* Status tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setStatus(tab.value)}
            className={`min-h-11 rounded-t-lg border-b-2 px-4 py-3 text-sm font-medium transition-colors sm:px-6 ${
              status === tab.value
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-stone-500 hover:text-stone-700 hover:border-stone-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row">
        <select
          value={badgeType}
          onChange={(e) => setBadgeType(e.target.value)}
          className="px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
        >
          <option value="">全バッジタイプ</option>
          {BADGE_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="企業名で検索..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md flex-1 px-4 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
        />
      </div>

      {/* Content */}
      {loading ? (
        <div className="text-center py-12 text-stone-500">読み込み中...</div>
      ) : error ? (
        <div className="text-center py-12 text-red-500">{error}</div>
      ) : applications.length === 0 ? (
        <div className="text-center py-12 text-stone-500">該当する申請はありません</div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[58rem]">
              <thead className="bg-stone-50 border-b border-stone-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                    企業名
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                    バッジタイプ
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                    申請者
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                    申請日
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                    ステータス
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {applications.map((app) => {
                  const badge = STATUS_BADGE[app.status as TabStatus]
                  const badgeLabel =
                    BADGE_TYPE_LABELS[app.badgeType as keyof typeof BADGE_TYPE_LABELS] ?? app.badgeType
                  return (
                    <tr key={app.id} className="hover:bg-stone-50">
                      <td className="px-6 py-4">
                        <Link
                          href={`/admin/companies/${app.companyId}`}
                          className="text-brand-primary hover:underline font-medium"
                        >
                          {app.companyName}
                        </Link>
                      </td>
                      <td className="px-6 py-4 text-sm text-stone-600">{badgeLabel}</td>
                      <td className="px-6 py-4 text-sm text-stone-600">{app.applicantName}</td>
                      <td className="px-6 py-4 text-sm text-stone-600">
                        {new Date(app.createdAt).toLocaleDateString('ja-JP')}
                      </td>
                      <td className="px-6 py-4">
                        {badge && (
                          <span
                            className={`inline-block px-2 py-1 text-xs font-medium rounded-full ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <Link
                          href={`/admin/badge-applications/${app.id}`}
                          className="text-sm text-brand-primary hover:underline"
                        >
                          詳細
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="min-h-11 rounded border border-stone-300 px-4 py-2 text-sm hover:bg-stone-50 disabled:opacity-50"
              >
                前へ
              </button>
              <span className="inline-flex min-h-11 items-center px-3 py-1 text-sm text-stone-600">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="min-h-11 rounded border border-stone-300 px-4 py-2 text-sm hover:bg-stone-50 disabled:opacity-50"
              >
                次へ
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
