'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ApplicationCard } from './ApplicationCard'
import type { ApplicationListItem } from '@/lib/applications/helpers'

interface ApplicationListProps {
  applications: ApplicationListItem[]
  projectId: string
}

const STATUS_FILTERS = [
  { value: '', label: 'すべて' },
  { value: 'pending', label: '審査待ち' },
  { value: 'approved', label: '承認済み' },
  { value: 'rejected', label: '見送り' },
]

export function ApplicationList({
  applications: initialApplications,
  projectId,
}: ApplicationListProps) {
  const router = useRouter()
  const [applications, setApplications] = useState(initialApplications)
  useEffect(() => {
    setApplications(initialApplications)
  }, [initialApplications])
  const [statusFilter, setStatusFilter] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const filteredApplications = statusFilter
    ? applications.filter((a) => a.status === statusFilter)
    : applications

  const handleApprove = useCallback(
    async (applicationId: string) => {
      if (!confirm('この応募を承認しますか？マッチングが成立します。')) return

      setIsLoading(true)
      setError(null)

      try {
        const res = await fetch(`/api/applications/${applicationId}/approve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        })

        if (!res.ok) {
          const data = await res.json()
          setError(data.error || 'エラーが発生しました')
          if (res.status === 404) {
            // Already processed - refresh the list
            router.refresh()
          }
          return
        }

        // Update local state
        setApplications((prev) =>
          prev.map((a) =>
            a.id === applicationId ? { ...a, status: 'approved' } : a
          )
        )
        router.refresh()
      } catch {
        setError('通信エラーが発生しました')
      } finally {
        setIsLoading(false)
      }
    },
    [router]
  )

  const handleReject = useCallback(
    async (applicationId: string) => {
      if (!confirm('この応募を見送りますか？')) return

      setIsLoading(true)
      setError(null)

      try {
        const res = await fetch(`/api/applications/${applicationId}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        })

        if (!res.ok) {
          const data = await res.json()
          setError(data.error || 'エラーが発生しました')
          if (res.status === 404) {
            router.refresh()
          }
          return
        }

        setApplications((prev) =>
          prev.map((a) =>
            a.id === applicationId ? { ...a, status: 'rejected' } : a
          )
        )
        router.refresh()
      } catch {
        setError('通信エラーが発生しました')
      } finally {
        setIsLoading(false)
      }
    },
    [router]
  )

  return (
    <div className="space-y-4">
      {/* Status filter */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => setStatusFilter(filter.value)}
            className={`min-h-11 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
              statusFilter === filter.value
                ? 'bg-brand-primary text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Application cards */}
      {filteredApplications.length === 0 ? (
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-8 text-center">
          <p className="text-sm text-stone-500">
            {statusFilter ? '該当する応募はありません' : '応募はまだありません'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredApplications.map((application) => (
            <ApplicationCard
              key={application.id}
              application={application}
              onApprove={handleApprove}
              onReject={handleReject}
              isLoading={isLoading}
            />
          ))}
        </div>
      )}

      {/* Back link */}
      <div className="pt-2">
        <button
          type="button"
          onClick={() => router.push(`/projects/${projectId}`)}
          className="inline-flex min-h-11 items-center rounded-md px-2 text-sm text-brand-primary hover:text-brand-primary"
        >
          ← 案件詳細に戻る
        </button>
      </div>
    </div>
  )
}
