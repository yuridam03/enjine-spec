import { buildAdminListCursor } from '@/lib/admin/search'
import { sanitizeText } from '@/lib/validations/common'
import { createAdminClient } from '@/lib/supabase/admin'
import type { CompanyRow } from '@/lib/companies/helpers'
import {
  buildCompanyProfileRevisionSummary,
  buildCompanyProfileSnapshotFromRow,
  normalizeCompanyProfileSnapshot,
  type CompanyProfileRevisionRow,
  type CompanyProfileRevisionStatus,
  type CompanyProfileSnapshot,
} from '@/lib/companies/profile-revisions'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50

type AdminUserLookup = {
  id: string
  display_name: string
  email: string | null
}

export interface AdminCompanyProfileRevisionListItem {
  id: string
  companyId: string
  companyName: string
  status: CompanyProfileRevisionStatus
  changedFields: string[]
  submittedAt: string
  reviewedAt: string | null
  rejectionReason: string | null
  requestedByUserId: string
  requestedByName: string | null
}

export interface AdminCompanyProfileRevisionDetail {
  id: string
  companyId: string
  companyName: string
  companyStatus: string
  status: CompanyProfileRevisionStatus
  changedFields: string[]
  diff: ReturnType<typeof buildCompanyProfileRevisionSummary>['diff']
  requestedByUserId: string
  requestedByName: string | null
  requestedByEmail: string | null
  submittedAt: string
  reviewedAt: string | null
  reviewedByName: string | null
  rejectionReason: string | null
  approvedSnapshot: CompanyProfileSnapshot
  proposedSnapshot: CompanyProfileSnapshot
  reviewSnapshotVersion: string
  recentRevisions: Array<{
    id: string
    status: CompanyProfileRevisionStatus
    submittedAt: string
    reviewedAt: string | null
    rejectionReason: string | null
  }>
}

function buildRevisionCursorFilter(cursor: string): string {
  const separatorIndex = cursor.lastIndexOf('|')
  const cursorDate = cursor.slice(0, separatorIndex)
  const cursorId = cursor.slice(separatorIndex + 1)

  return `created_at.lt.${cursorDate},and(created_at.eq.${cursorDate},id.lt.${cursorId})`
}

async function fetchCompaniesMap(companyIds: string[]) {
  if (companyIds.length === 0) {
    return new Map<string, CompanyRow>()
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .in('id', companyIds)

  if (error) {
    throw new Error(error.message)
  }

  return new Map((data ?? []).map((company) => [company.id, company as CompanyRow]))
}

async function fetchUsersMap(userIds: string[]) {
  if (userIds.length === 0) {
    return new Map<string, AdminUserLookup>()
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('users')
    .select('id, display_name, email')
    .in('id', userIds)

  if (error) {
    throw new Error(error.message)
  }

  return new Map((data ?? []).map((user) => [user.id, user as AdminUserLookup]))
}

export async function getAdminCompanyProfileRevisionsList({
  status,
  search,
  cursor,
  limit,
}: {
  status: CompanyProfileRevisionStatus
  search: string | null
  cursor: string | null
  limit?: number
}): Promise<{
  revisions: AdminCompanyProfileRevisionListItem[]
  nextCursor: string | null
}> {
  const supabase = createAdminClient()
  const normalizedLimit =
    limit && limit >= 1 && limit <= MAX_LIMIT ? limit : DEFAULT_LIMIT
  const sanitizedSearch = search ? sanitizeText(search) : null

  let query: any = (supabase as any)
    .from('company_profile_revisions')
    .select('*')
    .eq('status', status)

  if (cursor) {
    query = query.or(buildRevisionCursorFilter(cursor))
  }

  const fetchLimit = sanitizedSearch ? Math.max(normalizedLimit * 5, 100) : normalizedLimit + 1
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(fetchLimit)

  if (error) {
    throw new Error(error.message)
  }

  let revisions = (data ?? []) as CompanyProfileRevisionRow[]

  const companiesMap = await fetchCompaniesMap(
    Array.from(new Set(revisions.map((revision) => revision.company_id))),
  )
  const usersMap = await fetchUsersMap(
    Array.from(new Set(revisions.map((revision) => revision.requested_by_user_id))),
  )

  if (sanitizedSearch) {
    const loweredSearch = sanitizedSearch.toLowerCase()
    revisions = revisions.filter((revision) => {
      const company = companiesMap.get(revision.company_id)
      const proposed = normalizeCompanyProfileSnapshot(revision.proposed_profile_json)
      return [company?.name, proposed.name]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLowerCase().includes(loweredSearch))
    })
  }

  const hasMore = revisions.length > normalizedLimit
  const trimmed = hasMore ? revisions.slice(0, normalizedLimit) : revisions

  return {
    revisions: trimmed.map((revision) => {
      const company = companiesMap.get(revision.company_id)
      const requester = usersMap.get(revision.requested_by_user_id)
      const summary = buildCompanyProfileRevisionSummary(revision)

      return {
        id: revision.id,
        companyId: revision.company_id,
        companyName: company?.name ?? '不明な企業',
        status: revision.status,
        changedFields: summary.changedFields,
        submittedAt: revision.created_at,
        reviewedAt: revision.reviewed_at,
        rejectionReason: revision.rejection_reason,
        requestedByUserId: revision.requested_by_user_id,
        requestedByName: requester?.display_name ?? null,
      }
    }),
    nextCursor:
      hasMore && trimmed.length > 0
        ? buildAdminListCursor(trimmed[trimmed.length - 1].created_at, trimmed[trimmed.length - 1].id)
        : null,
  }
}

export async function getAdminCompanyProfileRevisionDetail(
  revisionId: string,
): Promise<AdminCompanyProfileRevisionDetail | null> {
  const supabase = createAdminClient()
  const { data, error } = await (supabase as unknown as {
    from: (table: string) => {
      select: (columns: string) => {
        eq: (column: string, value: string) => {
          single: () => Promise<{ data: unknown; error: { message?: string } | null }>
        }
      }
    }
  })
    .from('company_profile_revisions')
    .select('*')
    .eq('id', revisionId)
    .single()

  if (error) {
    if (error.message?.includes('no rows') || error.message?.includes('not found')) {
      return null
    }
    throw new Error(error.message)
  }

  const revision = data as CompanyProfileRevisionRow
  const companiesMap = await fetchCompaniesMap([revision.company_id])
  const company = companiesMap.get(revision.company_id)
  if (!company) {
    return null
  }

  const userIds = [revision.requested_by_user_id, revision.reviewed_by_admin_id]
    .filter((value): value is string => Boolean(value))
  const usersMap = await fetchUsersMap(userIds)

  const { data: recentData, error: recentError } = await (supabase as unknown as {
    from: (table: string) => {
      select: (columns: string) => {
        eq: (column: string, value: string) => {
          order: (column: string, options: { ascending: boolean }) => {
            limit: (limit: number) => Promise<{ data: unknown[] | null; error: { message?: string } | null }>
          }
        }
      }
    }
  })
    .from('company_profile_revisions')
    .select('id, status, created_at, reviewed_at, rejection_reason')
    .eq('company_id', revision.company_id)
    .order('created_at', { ascending: false })
    .limit(5)

  if (recentError) {
    throw new Error(recentError.message)
  }

  const summary = buildCompanyProfileRevisionSummary(revision)
  return {
    id: revision.id,
    companyId: revision.company_id,
    companyName: company.name,
    companyStatus: company.status,
    status: revision.status,
    changedFields: summary.changedFields,
    diff: summary.diff,
    requestedByUserId: revision.requested_by_user_id,
    requestedByName: usersMap.get(revision.requested_by_user_id)?.display_name ?? null,
    requestedByEmail: usersMap.get(revision.requested_by_user_id)?.email ?? null,
    submittedAt: revision.created_at,
    reviewedAt: revision.reviewed_at,
    reviewedByName: revision.reviewed_by_admin_id
      ? usersMap.get(revision.reviewed_by_admin_id)?.display_name ?? null
      : null,
    rejectionReason: revision.rejection_reason,
    approvedSnapshot: buildCompanyProfileSnapshotFromRow(company),
    proposedSnapshot: normalizeCompanyProfileSnapshot(revision.proposed_profile_json),
    reviewSnapshotVersion: summary.editableSnapshotVersion,
    recentRevisions: ((recentData ?? []) as Array<{
      id: string
      status: CompanyProfileRevisionStatus
      created_at: string
      reviewed_at: string | null
      rejection_reason: string | null
    }>).map((item) => ({
      id: item.id,
      status: item.status,
      submittedAt: item.created_at,
      reviewedAt: item.reviewed_at,
      rejectionReason: item.rejection_reason,
    })),
  }
}
