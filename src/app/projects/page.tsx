import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { unstable_cache } from 'next/cache'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { projectRowToResponse } from '@/lib/projects/helpers'
import type { ProjectRow } from '@/lib/projects/helpers'
import { ProjectList } from '@/components/projects/ProjectList'
import { PublicPageWrapper } from '@/components/public/PublicPageWrapper'
import { getPublicProjectList, type PublicProjectListSort } from '@/lib/public/project-list'
import { AREA_VALUES } from '@/lib/constants/areas'
import { JOB_CATEGORY_VALUES } from '@/lib/constants/job-categories'
import { ProjectListingFilters } from '@/components/public/ProjectListingFilters'
import { Pagination } from '@/components/public/Pagination'
import { ProjectListCard } from '@/components/public/ProjectListCard'

const PAGE_SIZE = 20

export async function generateMetadata(): Promise<Metadata> {
  const user = await getCurrentUser()
  if (user?.phone_verified && user?.company_id) {
    return { title: '自社案件一覧 | 建設円陣' }
  }
  return {
    title: '案件一覧 | 建設円陣',
    description: '建設業界の案件一覧。エリアや職種で検索できます。',
  }
}

function parseSearchParams(raw: Record<string, string | string[] | undefined>) {
  const qRaw = typeof raw.q === 'string' ? raw.q.trim() : ''
  const q = qRaw || undefined

  const areaRaw = typeof raw.area === 'string' ? raw.area : undefined
  const area = areaRaw && AREA_VALUES.includes(areaRaw) ? areaRaw : undefined

  const categoryRaw = typeof raw.category === 'string' ? raw.category : undefined
  const category = categoryRaw && JOB_CATEGORY_VALUES.includes(categoryRaw) ? categoryRaw : undefined

  const sortRaw = typeof raw.sort === 'string' ? raw.sort : undefined
  const sort: PublicProjectListSort = sortRaw === 'oldest' ? 'oldest' : 'newest'

  const pageRaw = typeof raw.page === 'string' ? parseInt(raw.page, 10) : 1
  const page = Number.isNaN(pageRaw) || pageRaw < 1 ? 1 : pageRaw

  return { q, area, category, sort, page }
}

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function ProjectsPage({ searchParams }: Props) {
  const user = await getCurrentUser()

  // Authenticated user with company → existing behavior
  if (user?.phone_verified && user?.company_id) {
    const supabase = createAdminClient()

    const { data: company } = await supabase
      .from('companies')
      .select('status')
      .eq('id', user.company_id)
      .single()

    if (!company) redirect('/dashboard')

    const { data: projects } = await supabase
      .from('projects')
      .select('*')
      .eq('company_id', user.company_id)
      .order('updated_at', { ascending: false })

    return (
      <div className="mx-auto max-w-2xl px-4 py-6">
        <ProjectList
          projects={((projects as ProjectRow[]) ?? []).map(projectRowToResponse)}
          companyStatus={company.status}
        />
      </div>
    )
  }

  // Unauthenticated or incomplete registration → public listing
  const rawParams = await searchParams
  const { q, area, category, sort, page } = parseSearchParams(rawParams)

  const getCachedProjectList = unstable_cache(
    () => getPublicProjectList({ keyword: q, area, category, sort, page, limit: PAGE_SIZE }),
    ['public-projects-list', q ?? '', area ?? '', category ?? '', sort, String(page)],
    { revalidate: 3600, tags: ['public-projects-list'] },
  )

  const { items, totalCount } = await getCachedProjectList()

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)

  const paginationParams: Record<string, string> = {}
  if (q) paginationParams.q = q
  if (area) paginationParams.area = area
  if (category) paginationParams.category = category
  if (sort !== 'newest') paginationParams.sort = sort

  return (
    <PublicPageWrapper>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-2xl font-bold text-stone-900">案件一覧</h1>
          <p className="mt-1 text-sm text-stone-500">
            建設業界の案件を探す（{totalCount}件）
          </p>
        </div>

        <ProjectListingFilters
          currentQuery={q}
          currentArea={area}
          currentCategory={category}
          currentSort={sort}
          basePath="/projects"
        />

        {items.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((project) => (
              <ProjectListCard key={project.id} project={project} />
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-stone-200 bg-white p-8 text-center">
            <p className="text-stone-500">条件に一致する案件が見つかりませんでした</p>
            <Link
              href="/projects"
              className="mt-3 inline-block text-sm text-brand-primary hover:underline"
            >
              フィルタをクリアして全件表示
            </Link>
          </div>
        )}

        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          basePath="/projects"
          searchParams={paginationParams}
        />

        <div className="rounded-lg bg-brand-primary-light p-6 text-center">
          <p className="text-sm text-stone-700">
            建設円陣に無料登録して、案件に応募しましょう
          </p>
          <Link
            href="/auth/login"
            className="mt-3 inline-block rounded-md bg-brand-primary px-6 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
          >
            無料で登録して応募する
          </Link>
        </div>
      </div>
    </PublicPageWrapper>
  )
}
