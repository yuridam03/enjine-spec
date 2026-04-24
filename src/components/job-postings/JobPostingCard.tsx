'use client'

import Link from 'next/link'
import { JobPostingStatusBadge } from './JobPostingStatusBadge'
import type { JobPostingResponse } from '@/lib/job-postings/helpers'

interface JobPostingCardProps {
  jobPosting: JobPostingResponse
}

const JOB_TYPE_LABELS: Record<string, string> = {
  full_time: '正社員',
  contract: '契約社員',
  dispatch: '派遣社員',
  part_time: 'パート・アルバイト',
  freelance: '業務委託',
}

function formatUpdatedAt(dateStr: string): string {
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return ''
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays === 0) return '今日更新'
  if (diffDays === 1) return '1日前'
  if (diffDays < 30) return `${diffDays}日前`
  return date.toLocaleDateString('ja-JP')
}

export function JobPostingCard({ jobPosting }: JobPostingCardProps) {
  const location = [jobPosting.state, jobPosting.city].filter(Boolean).join(' ')
  const jobTypeLabel = JOB_TYPE_LABELS[jobPosting.jobType] ?? jobPosting.jobType

  return (
    <Link
      href={`/job-postings/${jobPosting.id}`}
      prefetch={false}
      className="block min-w-0 rounded-lg border border-stone-200 bg-white p-4 hover:border-brand-primary hover:shadow-sm"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <h3 className="min-w-0 break-words text-base font-semibold text-stone-900 line-clamp-2">
          {jobPosting.title}
        </h3>
        <div className="shrink-0 self-start">
          <JobPostingStatusBadge status={jobPosting.status} />
        </div>
      </div>

      <div className="mt-2 space-y-1 text-sm text-stone-600">
        {location && <p className="break-words">{location}</p>}
        {jobPosting.salary && <p className="break-words">{jobPosting.salary}</p>}
        {jobPosting.jobType && <p className="break-words">{jobTypeLabel}</p>}
        <div className="flex flex-col gap-1 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="shrink-0 text-xs text-stone-400">{formatUpdatedAt(jobPosting.updatedAt)}</p>
        </div>
      </div>
    </Link>
  )
}
