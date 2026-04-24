import type { Metadata } from 'next'
import { getCurrentUser } from '@/lib/auth/session'
import { getPublicJobPostingList } from '@/lib/public/job-posting'
import { PublicPageWrapper } from '@/components/public/PublicPageWrapper'
import { JobListPageContent } from '@/components/public/JobListPageContent'

export const revalidate = 3600

const PAGE_SIZE = 20

export const metadata: Metadata = {
  title: '求人一覧 | 建設円陣',
  description: '建設円陣で公開中の求人一覧です。',
}

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function parseSearchParams(raw: Record<string, string | string[] | undefined>) {
  const pageRaw = typeof raw.page === 'string' ? parseInt(raw.page, 10) : 1
  const page = Number.isNaN(pageRaw) || pageRaw < 1 ? 1 : pageRaw
  return { page }
}

export default async function JobsPage({ searchParams }: Props) {
  const user = await getCurrentUser()
  const rawParams = await searchParams
  const { page } = parseSearchParams(rawParams)

  const { items, totalCount } = await getPublicJobPostingList({
    page,
    limit: PAGE_SIZE,
  })

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const content = (
    <JobListPageContent
      items={items}
      totalCount={totalCount}
      currentPage={currentPage}
      totalPages={totalPages}
    />
  )

  if (!user || !user.phone_verified) {
    return <PublicPageWrapper>{content}</PublicPageWrapper>
  }

  return <div className="mx-auto max-w-4xl px-4 py-8">{content}</div>
}
