import { buildAdminOrIlikeFilter } from '@/lib/admin/search'
import { sanitizeText } from '@/lib/validations/common'
import { createAdminClient } from '@/lib/supabase/admin'

export interface AdminCompanySearchResult {
  id: string
  name: string
  address: string
  status: string
  /** 公開用ロゴURL（未設定のとき null） */
  logoUrl: string | null
}

type AdminCompanySearchRow = AdminCompanySearchResult & {
  users?: Array<{ id: string }>
}

export async function searchAdminCompanies({
  query,
  excludeCompanyId,
  requireCompanyUser = false,
}: {
  query: string
  excludeCompanyId?: string | null
  requireCompanyUser?: boolean
}): Promise<AdminCompanySearchResult[]> {
  const sanitizedQuery = sanitizeText(query)
  if (!sanitizedQuery) {
    return []
  }

  const supabase = createAdminClient()
  let builder = supabase
    .from('companies')
    .select(
      requireCompanyUser
        ? 'id, name, address, status, logo_url, users!inner(id)'
        : 'id, name, address, status, logo_url',
    )
    .eq('status', 'active')
    .or(buildAdminOrIlikeFilter(['name', 'address'], sanitizedQuery))

  if (excludeCompanyId) {
    builder = builder.neq('id', excludeCompanyId)
  }

  const { data, error } = await builder.order('name', { ascending: true }).limit(10)
  if (error) {
    throw new Error(error.message)
  }

  const companies = new Map<string, AdminCompanySearchResult>()

  for (const row of ((data ?? []) as unknown as AdminCompanySearchRow[])) {
    if (companies.has(row.id)) {
      continue
    }

    companies.set(row.id, {
      id: row.id,
      name: row.name,
      address: row.address,
      status: row.status,
      logoUrl: (row as { logo_url?: string | null }).logo_url ?? null,
    })
  }

  return [...companies.values()]
}
