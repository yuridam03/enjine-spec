import { createAdminClient } from '@/lib/supabase/admin'

const PUBLIC_PROJECT_LIST_SELECT =
  'id, title, description, location, start_date, end_date, compensation, required_job_categories, required_headcount, status, created_at, company:companies!inner(id, name, logo_url, average_rating)'

export interface ProjectListCompany {
  id: string
  name: string
  logo_url: string | null
  average_rating: number
}

export interface ProjectListItem {
  id: string
  title: string
  description: string
  location: string
  start_date: string
  end_date: string
  compensation: string
  required_job_categories: string[]
  required_headcount: number
  status: string
  created_at: string
  company: ProjectListCompany
}

export interface ProjectListResult {
  items: ProjectListItem[]
  totalCount: number
}

export type PublicProjectListSort = 'newest' | 'oldest'

interface GetPublicProjectListParams {
  keyword?: string
  area?: string
  category?: string
  sort?: PublicProjectListSort
  page: number
  limit: number
}

export async function getPublicProjectList({
  keyword,
  area,
  category,
  sort = 'newest',
  page,
  limit,
}: GetPublicProjectListParams): Promise<ProjectListResult> {
  const supabase = createAdminClient()

  // Count query first (inner join to exclude inactive companies)
  let countQuery = supabase
    .from('projects')
    .select('id, companies!inner(id)', { count: 'exact', head: true })
    .eq('status', 'published')
    .eq('listing_paused', false)
    .eq('companies.status', 'active')

  if (area) {
    countQuery = countQuery.ilike('location', `%${area}%`)
  }
  if (category) {
    countQuery = countQuery.contains('required_job_categories', [category])
  }
  if (keyword) {
    countQuery = countQuery.ilike('title', `%${keyword}%`)
  }

  const { count } = await countQuery
  const totalCount = count ?? 0

  if (totalCount === 0) {
    return { items: [], totalCount: 0 }
  }

  // Clamp page to valid range
  const totalPages = Math.ceil(totalCount / limit)
  const clampedPage = Math.min(page, totalPages)

  // Data query
  let dataQuery = supabase
    .from('projects')
    .select(PUBLIC_PROJECT_LIST_SELECT)
    .eq('status', 'published')
    .eq('listing_paused', false)
    .eq('companies.status', 'active')

  if (area) {
    dataQuery = dataQuery.ilike('location', `%${area}%`)
  }
  if (category) {
    dataQuery = dataQuery.contains('required_job_categories', [category])
  }
  if (keyword) {
    dataQuery = dataQuery.ilike('title', `%${keyword}%`)
  }

  const ascending = sort === 'oldest'
  dataQuery = dataQuery
    .order('created_at', { ascending })
    .order('id', { ascending })

  const offset = (clampedPage - 1) * limit
  const { data, error } = await dataQuery.range(offset, offset + limit - 1)

  if (error || !data) {
    return { items: [], totalCount: 0 }
  }

  // Normalize required_job_categories (null → [])
  const items = (data as ProjectListItem[]).map((item) => ({
    ...item,
    required_job_categories: item.required_job_categories ?? [],
  }))

  return {
    items,
    totalCount,
  }
}
