import type {
  AttributionAggregationRows,
  AttributionApplicationRow,
  AttributionFilters,
  AttributionSignupLinkRow,
  AttributionTouchRow,
} from '@/lib/admin/attribution/types'
import { createAdminClient } from '@/lib/supabase/admin'

type QueryBuilder = {
  gte(column: string, value: string): QueryBuilder
  lte(column: string, value: string): QueryBuilder
  in(column: string, values: string[]): QueryBuilder
  eq(column: string, value: string): QueryBuilder
}

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function normalizeEndDate(endDate: string): string {
  if (!DATE_ONLY_PATTERN.test(endDate)) {
    return endDate
  }

  return `${endDate}T23:59:59.999Z`
}

function applyTouchFilters(query: QueryBuilder, filters: AttributionFilters) {
  let nextQuery = query

  if (filters.startDate) {
    nextQuery = nextQuery.gte('attributed_at', filters.startDate)
  }

  if (filters.endDate) {
    nextQuery = nextQuery.lte('attributed_at', normalizeEndDate(filters.endDate))
  }

  if (filters.sourceTypes.length > 0) {
    nextQuery = nextQuery.in('source_type', filters.sourceTypes)
  }

  if (filters.utmCampaign) {
    nextQuery = nextQuery.eq('utm_campaign', filters.utmCampaign)
  }

  if (filters.searchKeyword) {
    nextQuery = nextQuery.eq('search_keyword', filters.searchKeyword)
  }

  return nextQuery
}

function uniqueSessionKeys(rows: AttributionSignupLinkRow[]): string[] {
  return [...new Set(rows.map((row) => row.session_key).filter((value): value is string => Boolean(value)))]
}

async function fetchTouchRows(
  touchpointType: 'first_touch' | 'latest_touch',
  filters: AttributionFilters,
  signupLinkRows: AttributionSignupLinkRow[]
): Promise<AttributionTouchRow[]> {
  const sessionKeys = uniqueSessionKeys(signupLinkRows)
  if (sessionKeys.length === 0) {
    return []
  }

  const userIdBySessionKey = new Map(
    signupLinkRows
      .filter((row): row is AttributionSignupLinkRow & { session_key: string } => Boolean(row.session_key))
      .map((row) => [row.session_key, row.internal_user_id])
  )

  const supabase = createAdminClient()
  const query = applyTouchFilters(
    supabase
      .from('attributions')
      .select(
        `
          id,
          session_key,
          touchpoint_type,
          source_type,
          utm_campaign,
          search_keyword,
          attributed_at,
          landing_page,
          landing_path
        `
      )
      .eq('touchpoint_type', touchpointType)
      .in('session_key', sessionKeys),
    filters
  ) as unknown as PromiseLike<{ data: unknown; error: unknown }>

  const { data, error } = await query

  if (error) {
    throw error
  }

  return ((data ?? []) as Array<{
    id: string
    session_key: string | null
    touchpoint_type: 'first_touch' | 'latest_touch'
    source_type: AttributionTouchRow['source_type']
    utm_campaign: string | null
    search_keyword: string | null
    attributed_at: string
    landing_page: string
    landing_path: string | null
  }>)
    .flatMap((row) => {
      const internalUserId = row.session_key ? userIdBySessionKey.get(row.session_key) : null
      if (!internalUserId) {
        return []
      }

      return {
        attribution_id: row.id,
        internal_user_id: internalUserId,
        touchpoint_type: row.touchpoint_type,
        source_type: row.source_type,
        utm_campaign: row.utm_campaign,
        search_keyword: row.search_keyword,
        attributed_at: row.attributed_at,
        landing_page: row.landing_page,
        landing_path: row.landing_path,
      }
    })
}

async function fetchSignupLinkRows(): Promise<AttributionSignupLinkRow[]> {
  const { data, error } = await createAdminClient()
    .from('attribution_user_links')
    .select('attribution_id, user_id, linked_at, link_type, attributions(session_key)')
    .eq('link_type', 'signup')

  if (error) {
    throw error
  }

  return ((data ?? []) as Array<{
    attribution_id: string
    user_id: string
    linked_at: string
    link_type: AttributionSignupLinkRow['link_type']
    attributions: { session_key: string | null } | null
  }>).map((row) => ({
    attribution_id: row.attribution_id,
    internal_user_id: row.user_id,
    linked_at: row.linked_at,
    link_type: row.link_type,
    session_key: row.attributions?.session_key ?? null,
  }))
}

async function fetchApplicationRows(): Promise<AttributionApplicationRow[]> {
  const { data, error } = await createAdminClient()
    .from('applications')
    .select('id, assigned_user_ids, status, created_at, updated_at')
    .eq('status', 'approved')
    .order('updated_at', { ascending: true })
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) {
    throw error
  }

  return ((data ?? []) as Array<{
    id: string
    assigned_user_ids: string[]
    status: AttributionApplicationRow['status']
    created_at: string
    updated_at: string
  }>).flatMap((row) =>
    row.assigned_user_ids.map((userId) => ({
      application_id: row.id,
      internal_user_id: userId,
      status: row.status,
      assigned_user_ids: row.assigned_user_ids,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }))
  )
}

export async function fetchAttributionAggregationRows(
  filters: AttributionFilters
): Promise<AttributionAggregationRows> {
  const signupLinkRows = await fetchSignupLinkRows()
  const [firstTouchRows, latestTouchRows, applicationRows] = await Promise.all([
    fetchTouchRows('first_touch', filters, signupLinkRows),
    fetchTouchRows('latest_touch', filters, signupLinkRows),
    fetchApplicationRows(),
  ])

  if (!filters.matchedOnly) {
    return {
      firstTouchRows,
      latestTouchRows,
      signupLinkRows,
      applicationRows,
    }
  }

  const matchedUserIds = new Set(
    applicationRows
      .filter((row) => row.status === 'approved' && row.assigned_user_ids.includes(row.internal_user_id))
      .map((row) => row.internal_user_id)
  )

  return {
    firstTouchRows: firstTouchRows.filter((row) => matchedUserIds.has(row.internal_user_id)),
    latestTouchRows: latestTouchRows.filter((row) => matchedUserIds.has(row.internal_user_id)),
    signupLinkRows: signupLinkRows.filter((row) => matchedUserIds.has(row.internal_user_id)),
    applicationRows: applicationRows.filter((row) => matchedUserIds.has(row.internal_user_id)),
  }
}
