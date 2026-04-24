'use client'

import { useState } from 'react'
import Link from 'next/link'
import { JobPostingCard } from './JobPostingCard'
import type { JobPostingResponse } from '@/lib/job-postings/helpers'

interface JobPostingListProps {
  jobPostings: JobPostingResponse[]
  companyStatus: string
}

const STATUS_TABS = [
  { key: 'all', label: 'すべて' },
  { key: 'draft', label: '下書き' },
  { key: 'under_review', label: '審査中' },
  { key: 'published', label: '公開中' },
  { key: 'rejected', label: '差し戻し' },
  { key: 'closed', label: '掲載終了' },
] as const

export function JobPostingList({ jobPostings, companyStatus }: JobPostingListProps) {
  const [activeTab, setActiveTab] = useState<string>('all')

  const filteredPostings =
    activeTab === 'all'
      ? jobPostings
      : jobPostings.filter((jp) => jp.status === activeTab)

  const countByStatus = (status: string) =>
    jobPostings.filter((jp) => jp.status === status).length

  const isProvisional = companyStatus === 'provisional'

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-serif text-xl font-bold text-stone-900">自社求人管理</h1>
        {isProvisional ? (
          <span className="text-sm text-stone-500">
            本登録後に求人を作成できます
          </span>
        ) : (
          <Link
            href="/job-postings/new"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
          >
            新規作成
          </Link>
        )}
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {STATUS_TABS.map((tab) => {
          const count = tab.key === 'all' ? jobPostings.length : countByStatus(tab.key)
          const isActive = activeTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-brand-primary bg-brand-primary-light text-brand-primary'
                  : 'border-stone-200 text-stone-500 hover:border-stone-300 hover:text-stone-700'
              }`}
            >
              {tab.label}
              <span
                className={`ml-1 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-xs ${
                  isActive ? 'bg-brand-primary-light text-brand-primary' : 'bg-stone-100 text-stone-500'
                }`}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Job posting cards */}
      {filteredPostings.length === 0 ? (
        <div className="py-12 text-center text-sm text-stone-500">
          {activeTab === 'all'
            ? '求人はまだありません'
            : '該当する求人はありません'}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPostings.map((jp) => (
            <JobPostingCard key={jp.id} jobPosting={jp} />
          ))}
        </div>
      )}
    </div>
  )
}
