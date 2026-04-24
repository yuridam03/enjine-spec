import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  buildProjectVerifiedCompanyOrClause,
  parseSearchParams,
  parseCompensationAmount,
  projectSearchResultToResponse,
} from '@/lib/projects/search'

/** Escape a value for use inside PostgREST or() expressions.
 *  Wraps in double-quotes and escapes inner quotes/commas. */
function escapePostgrestValue(value: string): string {
  return `"${value.replace(/"/g, '\\"')}"`
}

export async function GET(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const filters = parseSearchParams(request.nextUrl.searchParams)
  const supabase = createAdminClient()
  const hasCompensationFilter =
    filters.compensationMin !== undefined || filters.compensationMax !== undefined
  const verifiedCompanyClause = buildProjectVerifiedCompanyOrClause()
  type QueryChain = ReturnType<ReturnType<typeof supabase.from>['select']>
  type CursorProject = {
    id: string
    compensation: string
    created_at: string
    information_richness_score?: number | null
  }

  // Shared filter builder for count and data queries
  function applyFilters(query: QueryChain) {
    let q = query.eq('status', 'published').eq('listing_paused', false)
    if (filters.jobCategory) {
      q = q.contains('required_job_categories', [filters.jobCategory])
    }
    if (filters.location) {
      q = q.ilike('location', `%${filters.location}%`)
    }
    if (filters.dateFrom) {
      q = q.gte('end_date', filters.dateFrom)
    }
    if (filters.dateTo) {
      q = q.lte('start_date', filters.dateTo)
    }
    return q
  }

  function applyVerifiedCompanyFilter(query: QueryChain) {
    return query.or(verifiedCompanyClause, { referencedTable: 'companies' })
  }

  const countQuery = filters.verifiedOnly
    ? applyVerifiedCompanyFilter(
        applyFilters(
          supabase
            .from('projects')
            .select('id, companies!inner(id)', { count: 'exact', head: true }),
        ),
      )
    : applyFilters(
        supabase.from('projects').select('id', { count: 'exact', head: true }),
      )

  let dataQuery = filters.verifiedOnly
    ? applyVerifiedCompanyFilter(
        applyFilters(
          supabase
            .from('projects')
            .select('*, company:companies!inner(id, name, logo_url)'),
        ),
      )
    : applyFilters(
        supabase.from('projects').select('*, company:companies(id, name, logo_url)'),
      )

  // Sort
  if (filters.sort === 'compensation_desc') {
    dataQuery = dataQuery
      .order('compensation', { ascending: false })
      .order('id', { ascending: false })
  } else if (filters.sort === 'recommended') {
    dataQuery = dataQuery
      .order('information_richness_score', { ascending: false })
      .order('id', { ascending: false })
  } else {
    dataQuery = dataQuery
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
  }

  const cursorSelectColumns =
    filters.sort === 'compensation_desc'
      ? filters.verifiedOnly
        ? 'compensation, id, companies!inner(id)'
        : 'compensation, id'
      : filters.sort === 'recommended'
        ? filters.verifiedOnly
          ? 'information_richness_score, id, companies!inner(id)'
          : 'information_richness_score, id'
        : filters.verifiedOnly
          ? 'created_at, compensation, id, companies!inner(id)'
          : 'created_at, compensation, id'

  // Cursor pagination (data query only)
  if (filters.cursor) {
    let cursorQuery = supabase
      .from('projects')
      .select(cursorSelectColumns)
      .eq('id', filters.cursor)
      .eq('status', 'published')
      .eq('listing_paused', false)

    if (filters.verifiedOnly) {
      cursorQuery = applyVerifiedCompanyFilter(cursorQuery)
    }

    const { data: cursorProject } = (await cursorQuery.single()) as {
      data: CursorProject | null
      error: unknown
    }

    if (cursorProject) {
      if (filters.sort === 'compensation_desc') {
        const comp = escapePostgrestValue(cursorProject.compensation)
        dataQuery = dataQuery.or(
          `compensation.lt.${comp},and(compensation.eq.${comp},id.lt.${cursorProject.id})`
        )
      } else if (filters.sort === 'recommended') {
        const score = cursorProject.information_richness_score
        if (typeof score === 'number' && Number.isFinite(score)) {
          dataQuery = dataQuery.or(
            `information_richness_score.lt.${score},and(information_richness_score.eq.${score},id.lt.${cursorProject.id})`
          )
        }
      } else {
        dataQuery = dataQuery.or(
          `created_at.lt.${cursorProject.created_at},and(created_at.eq.${cursorProject.created_at},id.lt.${cursorProject.id})`
        )
      }
    }
  }

  // When compensation filter is active, fetch more rows to compensate for
  // app-layer filtering that may remove entries after DB fetch.
  const fetchMultiplier = hasCompensationFilter ? 3 : 1
  const fetchLimit = (filters.limit + 1) * fetchMultiplier
  dataQuery = dataQuery.limit(fetchLimit)

  const [dataResult, countResult] = await Promise.all([dataQuery, countQuery])

  if (dataResult.error) {
    console.error('Project search failed:', dataResult.error)
    return NextResponse.json({ error: 'Failed to search projects' }, { status: 500 })
  }

  if (countResult.error) {
    console.error('Project count failed:', countResult.error)
    return NextResponse.json({ error: 'Failed to count projects' }, { status: 500 })
  }

  // App-layer compensation filter
  let filteredProjects = dataResult.data ?? []
  if (hasCompensationFilter) {
    filteredProjects = filteredProjects.filter((p: Record<string, unknown>) => {
      const comp = p.compensation
      const amount = parseCompensationAmount(typeof comp === 'string' ? comp : '')
      if (amount === null) return true // unparseable → include
      if (filters.compensationMin !== undefined && amount < filters.compensationMin) return false
      if (filters.compensationMax !== undefined && amount > filters.compensationMax) return false
      return true
    })
  }

  const hasMore = filteredProjects.length > filters.limit
  const results = filteredProjects.slice(0, filters.limit)
  const nextCursor = hasMore ? (results[results.length - 1] as Record<string, unknown>)?.id as string : null

  // When compensation filter is active, totalCount from DB is an approximation
  // since it doesn't account for app-layer filtering.
  const totalCount = countResult.count ?? 0

  return NextResponse.json({
    projects: results.map((r: Record<string, unknown>) => projectSearchResultToResponse(r)),
    nextCursor,
    totalCount,
  })
}
