import type { AdminProjectListItem, AdminProjectListRow } from '@/lib/admin/projects/helpers'
import { adminProjectListItemToResponse } from '@/lib/admin/projects/helpers'
import { buildAdminListCursor, buildAdminListOrFilter } from '@/lib/admin/search'
import { sanitizeText } from '@/lib/validations/common'
import { createAdminClient } from '@/lib/supabase/admin'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50

export type ProjectStatusFilter = 'under_review' | 'published' | 'rejected' | 'all'

export interface ProjectCounts {
  underReview: number
  published: number
  rejected: number
  total: number
}

export async function getAdminProjectsList({
  status,
  query,
  cursor,
  limit,
}: {
  status: ProjectStatusFilter
  query: string | null
  cursor: string | null
  limit?: number
}): Promise<{
  projects: AdminProjectListItem[]
  counts: ProjectCounts
  nextCursor: string | null
}> {
  const supabase = createAdminClient()
  const normalizedLimit =
    limit && limit >= 1 && limit <= MAX_LIMIT ? limit : DEFAULT_LIMIT
  const sanitizedQuery = query ? sanitizeText(query) : null

  let dbQuery = supabase
    .from('projects')
    .select(
      'id, title, company_id, created_by_user_id, location, start_date, end_date, status, rejection_reason, created_at, updated_at, companies!inner(name)',
    )

  if (status !== 'all') {
    dbQuery = dbQuery.eq('status', status)
  }

  const isAscending = status === 'under_review'
  const combinedFilter = buildAdminListOrFilter({
    searchColumns: ['title', 'companies.name'],
    query: sanitizedQuery,
    cursor,
    ascending: isAscending,
    timestampColumn: status === 'under_review' ? 'updated_at' : 'created_at',
  })

  if (combinedFilter) {
    dbQuery = dbQuery.or(combinedFilter)
  }

  const timestampColumn = status === 'under_review' ? 'updated_at' : 'created_at'
  dbQuery = dbQuery
    .order(timestampColumn, { ascending: isAscending })
    .order('id', { ascending: isAscending })
    .limit(normalizedLimit + 1)

  const listPromise = Promise.resolve(dbQuery)
  const countsPromise = getAdminProjectCounts()
  const [{ data, error }, counts] = await Promise.all([listPromise, countsPromise])

  if (error) {
    throw new Error(error.message)
  }

  const rows = (data ?? []) as unknown as AdminProjectListRow[]
  const hasMore = rows.length > normalizedLimit
  const trimmed = hasMore ? rows.slice(0, normalizedLimit) : rows
  const projects = trimmed.map(adminProjectListItemToResponse)

  let nextCursor: string | null = null
  if (hasMore && trimmed.length > 0) {
    const last = trimmed[trimmed.length - 1]
    nextCursor = buildAdminListCursor(
      status === 'under_review' ? last.updated_at : last.created_at,
      last.id,
    )
  }

  return { projects, counts, nextCursor }
}

export async function getAdminProjectCounts(): Promise<ProjectCounts> {
  const supabase = createAdminClient()
  const [underReview, published, rejected, total] = await Promise.all([
    supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'under_review'),
    supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'published'),
    supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'rejected'),
    supabase.from('projects').select('id', { count: 'exact', head: true }),
  ])

  for (const response of [underReview, published, rejected, total]) {
    if (response.error) {
      throw new Error(response.error.message)
    }
  }

  return {
    underReview: underReview.count ?? 0,
    published: published.count ?? 0,
    rejected: rejected.count ?? 0,
    total: total.count ?? 0,
  }
}
