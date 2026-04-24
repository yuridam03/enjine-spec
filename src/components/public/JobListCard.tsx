import Link from 'next/link'
import type { PublicJobPostingListItem } from '@/lib/public/job-posting'
import { getSafeDisplayText } from '@/lib/render-guards'

const JOB_TYPE_LABELS: Record<string, string> = {
  full_time: '正社員',
  contract: '契約社員',
  dispatch: '派遣社員',
  part_time: 'パート・アルバイト',
  freelance: '業務委託',
}

function formatPublishedAt(dateStr: string | null): string {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('ja-JP')
}

export function JobListCard({ jobPosting }: { jobPosting: PublicJobPostingListItem }) {
  const title = getSafeDisplayText(jobPosting.title, '求人情報') ?? '求人情報'
  const companyName = getSafeDisplayText(jobPosting.company.name, '企業情報') ?? '企業情報'
  const location = [jobPosting.state, jobPosting.city].filter(Boolean).join(' ')
  const jobTypeLabel = JOB_TYPE_LABELS[jobPosting.job_type] ?? jobPosting.job_type
  const station = getSafeDisplayText(jobPosting.station)
  const salary = getSafeDisplayText(jobPosting.salary)

  return (
    <Link
      href={`/jobs/${jobPosting.id}`}
      className="block rounded-lg border border-stone-200 bg-white p-4 shadow-sm transition hover:border-brand-primary hover:shadow-md"
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-semibold text-stone-900">{title}</h3>
          <p className="mt-1 break-words text-sm text-stone-500">{companyName}</p>
        </div>
        {jobPosting.published_at && (
          <span className="shrink-0 text-xs text-stone-400">{formatPublishedAt(jobPosting.published_at)}</span>
        )}
      </div>

      <div className="mt-3 space-y-1 text-sm text-stone-600">
        {location && <p className="break-words">{location}</p>}
        {station && <p className="break-words">最寄り駅: {station}</p>}
        {salary && <p className="break-words">{salary}</p>}
        {jobTypeLabel && <p className="break-words">{jobTypeLabel}</p>}
      </div>
    </Link>
  )
}
