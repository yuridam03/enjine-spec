import Link from 'next/link'
import { Pagination } from './Pagination'
import { JobListCard } from './JobListCard'
import type { PublicJobPostingListItem } from '@/lib/public/job-posting'

interface JobListPageContentProps {
  items: PublicJobPostingListItem[]
  totalCount: number
  currentPage: number
  totalPages: number
}

export function JobListPageContent({
  items,
  totalCount,
  currentPage,
  totalPages,
}: JobListPageContentProps) {
  return (
    <div className="space-y-6 overflow-x-hidden">
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900">求人一覧</h1>
        <p className="mt-1 text-sm text-stone-500">公開中の求人を探す（{totalCount}件）</p>
      </div>

      {items.length > 0 ? (
        <div className="space-y-3">
          {items.map((jobPosting) => (
            <JobListCard key={jobPosting.id} jobPosting={jobPosting} />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-stone-200 bg-white p-8 text-center">
          <p className="text-stone-500">公開中の求人はまだありません</p>
          <Link href="/jobs" className="mt-3 inline-block text-sm text-brand-primary hover:underline">
            一覧を再読み込み
          </Link>
        </div>
      )}

      <Pagination currentPage={currentPage} totalPages={totalPages} basePath="/jobs" searchParams={{}} />

      <div className="rounded-lg bg-brand-primary-light p-6 text-center">
        <p className="text-sm text-stone-700">無料登録すると、企業情報やマッチング導線もまとめて確認できます</p>
        <Link
          href="/auth/login"
          className="mt-3 inline-block rounded-md bg-brand-primary px-6 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
        >
          無料で登録する
        </Link>
      </div>
    </div>
  )
}
