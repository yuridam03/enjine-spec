import AdminProjectsPageClient from '@/components/admin/AdminProjectsPageClient'
import type { ProjectCounts } from '@/lib/admin/projects/list'
import { getAdminProjectsList } from '@/lib/admin/projects/list'
import type { AdminProjectListItem } from '@/lib/admin/projects/helpers'

export default async function AdminProjectsPage() {
  const initialStatus = 'under_review'
  const initialQuery = ''
  let initialProjects: AdminProjectListItem[] = []
  let initialCounts: ProjectCounts = { underReview: 0, published: 0, rejected: 0, total: 0 }
  let initialNextCursor: string | null = null
  let initialError: string | undefined

  try {
    const { projects, counts, nextCursor } = await getAdminProjectsList({
      status: initialStatus,
      query: null,
      cursor: null,
    })
    initialProjects = projects
    initialCounts = counts
    initialNextCursor = nextCursor
  } catch {
    initialError = '案件一覧の取得に失敗しました'
  }

  return (
    <AdminProjectsPageClient
      initialStatus={initialStatus}
      initialQuery={initialQuery}
      initialProjects={initialProjects}
      initialCounts={initialCounts}
      initialNextCursor={initialNextCursor}
      initialError={initialError}
    />
  )
}
