import type { Metadata } from 'next'
import {
  getPublicCompanyList,
  type PublicCompanyListSort,
  type PublicCompanyPhotoFilter,
} from '@/lib/public/company-list'
import { AREA_VALUES } from '@/lib/constants/areas'
import { JOB_CATEGORY_VALUES } from '@/lib/constants/job-categories'
import { CompanyListCard } from '@/components/public/CompanyListCard'
import { CompanyListingFilters } from '@/components/public/CompanyListingFilters'
import { Pagination } from '@/components/public/Pagination'
import Link from 'next/link'

export const revalidate = 3600

const PAGE_SIZE = 20

export const metadata: Metadata = {
  title: '企業一覧 | 建設円陣',
  description: '建設業界の企業一覧。企業名、複数エリア、職種、写真の有無で検索できます。',
}

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function parseSearchParams(raw: Record<string, string | string[] | undefined>) {
  const qRaw = typeof raw.q === 'string' ? raw.q.trim() : ''
  const q = qRaw || undefined

  const areaValues = Array.isArray(raw.area)
    ? raw.area
    : typeof raw.area === 'string'
      ? [raw.area]
      : []
  const areas = [...new Set(areaValues.filter((value): value is string => AREA_VALUES.includes(value)))]

  const categoryRaw = typeof raw.category === 'string' ? raw.category : undefined
  const category = categoryRaw && JOB_CATEGORY_VALUES.includes(categoryRaw) ? categoryRaw : undefined

  const sortRaw = typeof raw.sort === 'string' ? raw.sort : undefined
  const sort: PublicCompanyListSort = sortRaw === 'updated' ? 'updated' : 'rating'

  const photosRaw = typeof raw.photos === 'string' ? raw.photos : undefined
  const photoFilter: PublicCompanyPhotoFilter | undefined =
    photosRaw === 'with' || photosRaw === 'without' ? photosRaw : undefined

  const pageRaw = typeof raw.page === 'string' ? parseInt(raw.page, 10) : 1
  const page = Number.isNaN(pageRaw) || pageRaw < 1 ? 1 : pageRaw

  return { q, areas, category, sort, photoFilter, page }
}

export default async function CompaniesListPage({ searchParams }: Props) {
  const rawParams = await searchParams
  const { q, areas, category, sort, photoFilter, page } = parseSearchParams(rawParams)

  const { items, totalCount } = await getPublicCompanyList({
    keyword: q,
    areas,
    category,
    sort,
    photoFilter,
    page,
    limit: PAGE_SIZE,
  })

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  // Clamp page to totalPages
  const currentPage = Math.min(page, totalPages)

  // Build searchParams for pagination links (exclude page)
  const paginationParams: Record<string, string | string[]> = {}
  if (q) paginationParams.q = q
  if (areas.length > 0) paginationParams.area = areas
  if (category) paginationParams.category = category
  if (sort !== 'rating') paginationParams.sort = sort
  if (photoFilter) paginationParams.photos = photoFilter

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900">企業一覧</h1>
        <p className="mt-1 text-sm text-stone-500">
          建設業界の企業を探す（{totalCount}件）
        </p>
      </div>

      <CompanyListingFilters
        currentQuery={q}
        currentAreas={areas}
        currentCategory={category}
        currentSort={sort}
        currentPhotoFilter={photoFilter}
        basePath="/companies"
      />

      {items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((company) => (
            <CompanyListCard key={company.id} company={company} />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-stone-200 bg-white p-8 text-center">
          <p className="text-stone-500">条件に一致する企業が見つかりませんでした</p>
          <Link
            href="/companies"
            className="mt-3 inline-block text-sm text-brand-primary hover:underline"
          >
            フィルタをクリアして全件表示
          </Link>
        </div>
      )}

      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        basePath="/companies"
        searchParams={paginationParams}
      />

      <div className="rounded-lg bg-brand-primary-light p-6 text-center">
        <p className="text-sm text-stone-700">
          建設円陣に無料登録して、企業の詳細を確認しましょう
        </p>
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
