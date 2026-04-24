import type { CompanyStatus } from '@/types/domain'
import { buildAdminListCursor } from '@/lib/admin/search'
import { sanitizeText } from '@/lib/validations/common'
import { createAdminClient } from '@/lib/supabase/admin'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50

export interface AdminCompanyListItem {
  id: string
  name: string
  address: string
  contactInfo: string
  status: CompanyStatus
  rejectionReason: string | null
  createdAt: string
}

function buildCompanyCursorFilter(cursor: string): string {
  const separatorIndex = cursor.lastIndexOf('|')
  const cursorDate = cursor.slice(0, separatorIndex)
  const cursorId = cursor.slice(separatorIndex + 1)

  return `created_at.lt.${cursorDate},and(created_at.eq.${cursorDate},id.lt.${cursorId})`
}

export async function getAdminCompaniesList({
  status,
  search,
  cursor,
  limit,
}: {
  status: CompanyStatus
  search: string | null
  cursor: string | null
  limit?: number
}): Promise<{
  companies: AdminCompanyListItem[]
  nextCursor: string | null
}> {
  const supabase = createAdminClient()
  const normalizedLimit =
    limit && limit >= 1 && limit <= MAX_LIMIT ? limit : DEFAULT_LIMIT
  const sanitizedSearch = search ? sanitizeText(search) : null
  let query = supabase
    .from('companies')
    .select('id, name, address, contact_info, status, rejection_reason, created_at')
    .eq('status', status)

  if (sanitizedSearch) {
    query = query.ilike('name', `%${sanitizedSearch}%`)
  }

  if (cursor) {
    query = query.or(buildCompanyCursorFilter(cursor))
  }

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(normalizedLimit + 1)

  if (error) {
    throw new Error(error.message)
  }

  const rows = (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    address: row.address,
    contactInfo: row.contact_info,
    status: row.status as CompanyStatus,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
  }))

  const hasMore = rows.length > normalizedLimit
  const companies = hasMore ? rows.slice(0, normalizedLimit) : rows
  const lastCompany = companies[companies.length - 1]
  const nextCursor =
    hasMore && lastCompany
      ? buildAdminListCursor(lastCompany.createdAt, lastCompany.id)
      : null

  return { companies, nextCursor }
}
