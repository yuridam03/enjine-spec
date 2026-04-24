import AdminJobPostingsPageClient from '@/components/admin/AdminJobPostingsPageClient'
import type { JobPostingCounts } from '@/lib/admin/job-postings/list'
import { getAdminJobPostingsList } from '@/lib/admin/job-postings/list'
import type { AdminJobPostingListItem } from '@/lib/admin/job-postings/helpers'

export default async function AdminJobPostingsPage() {
  const initialStatus = 'under_review'
  const initialQuery = ''
  let initialJobPostings: AdminJobPostingListItem[] = []
  let initialCounts: JobPostingCounts = {
    underReview: 0,
    published: 0,
    rejected: 0,
    closed: 0,
    total: 0,
  }
  let initialNextCursor: string | null = null
  let initialError: string | undefined

  try {
    const { jobPostings, counts, nextCursor } = await getAdminJobPostingsList({
      status: initialStatus,
      query: null,
      cursor: null,
    })
    initialJobPostings = jobPostings
    initialCounts = counts
    initialNextCursor = nextCursor
  } catch {
    initialError = '求人一覧の取得に失敗しました'
  }

  return (
    <AdminJobPostingsPageClient
      initialStatus={initialStatus}
      initialQuery={initialQuery}
      initialJobPostings={initialJobPostings}
      initialCounts={initialCounts}
      initialNextCursor={initialNextCursor}
      initialError={initialError}
    />
  )
}
