import type {
  AdminJobPostingListItem,
  AdminJobPostingListRow,
} from '@/lib/admin/job-postings/helpers'
import { adminJobPostingListItemToResponse } from '@/lib/admin/job-postings/helpers'
import { buildAdminListCursor, buildAdminListOrFilter } from '@/lib/admin/search'
import { sanitizeText } from '@/lib/validations/common'
import { createAdminClient } from '@/lib/supabase/admin'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50

export type JobPostingStatusFilter = 'under_review' | 'published' | 'rejected' | 'closed' | 'all'

export interface JobPostingCounts {
  underReview: number
  published: number
  rejected: number
  closed: number
  total: number
}

export async function getAdminJobPostingsList({
  status,
  query,
  cursor,
  limit,
}: {
  status: JobPostingStatusFilter
  query: string | null
  cursor: string | null
  limit?: number
}): Promise<{
  jobPostings: AdminJobPostingListItem[]
  counts: JobPostingCounts
  nextCursor: string | null
}> {
  const supabase = createAdminClient()
  const normalizedLimit =
    limit && limit >= 1 && limit <= MAX_LIMIT ? limit : DEFAULT_LIMIT
  const sanitizedQuery = query ? sanitizeText(query) : null

  let dbQuery = supabase
    .from('job_postings')
    .select(
      'id, title, company_id, reference_number, state, city, salary, job_type, status, rejection_reason, published_at, created_at, updated_at, companies!inner(name)',
    )

  if (status === 'all') {
    dbQuery = dbQuery.neq('status', 'draft')
  } else {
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
  const countsPromise = getAdminJobPostingCounts()
  const [{ data, error }, counts] = await Promise.all([listPromise, countsPromise])

  if (error) {
    throw new Error(error.message)
  }

  const rows = (data ?? []) as unknown as AdminJobPostingListRow[]
  const hasMore = rows.length > normalizedLimit
  const trimmed = hasMore ? rows.slice(0, normalizedLimit) : rows
  const jobPostings = trimmed.map(adminJobPostingListItemToResponse)

  let nextCursor: string | null = null
  if (hasMore && trimmed.length > 0) {
    const last = trimmed[trimmed.length - 1]
    nextCursor = buildAdminListCursor(
      status === 'under_review' ? last.updated_at : last.created_at,
      last.id,
    )
  }

  return { jobPostings, counts, nextCursor }
}

export async function getAdminJobPostingCounts(): Promise<JobPostingCounts> {
  const supabase = createAdminClient()
  const [underReview, published, rejected, closed, total] = await Promise.all([
    supabase
      .from('job_postings')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'under_review'),
    supabase
      .from('job_postings')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'published'),
    supabase
      .from('job_postings')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'rejected'),
    supabase
      .from('job_postings')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'closed'),
    supabase
      .from('job_postings')
      .select('id', { count: 'exact', head: true })
      .neq('status', 'draft'),
  ])

  for (const response of [underReview, published, rejected, closed, total]) {
    if (response.error) {
      throw new Error(response.error.message)
    }
  }

  return {
    underReview: underReview.count ?? 0,
    published: published.count ?? 0,
    rejected: rejected.count ?? 0,
    closed: closed.count ?? 0,
    total: total.count ?? 0,
  }
}
