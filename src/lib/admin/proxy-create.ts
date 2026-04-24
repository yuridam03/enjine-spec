import type { AdminJWTPayload } from '@/lib/auth/admin-jwt'
import { createAdminClient } from '@/lib/supabase/admin'

export const ADMIN_PROXY_CREATE_STATUSES = ['draft', 'under_review', 'published'] as const

export type AdminProxyCreateStatus = (typeof ADMIN_PROXY_CREATE_STATUSES)[number]

/** 案件（`/api/admin/projects` 系）の代理作成は 下書き or 公開 のみ。求人は従来どおり `parseAdminProxyCreateStatus`。 */
export const ADMIN_PROXY_PROJECT_STATUSES = ['draft', 'published'] as const

export type AdminProxyProjectStatus = (typeof ADMIN_PROXY_PROJECT_STATUSES)[number]

export function parseAdminProxyProjectStatus(
  value: unknown,
): AdminProxyProjectStatus | { error: string } {
  if (typeof value !== 'string' || !ADMIN_PROXY_PROJECT_STATUSES.includes(value as AdminProxyProjectStatus)) {
    return { error: 'status must be one of: draft, published' }
  }
  return value as AdminProxyProjectStatus
}

export type AdminProxyCreateContext = {
  companyId: string
  companyName: string
  actingUserId: string
}

export function parseAdminProxyCreateStatus(
  value: unknown,
): AdminProxyCreateStatus | { error: string } {
  if (typeof value !== 'string' || !ADMIN_PROXY_CREATE_STATUSES.includes(value as AdminProxyCreateStatus)) {
    return { error: 'status must be one of: draft, under_review, published' }
  }

  return value as AdminProxyCreateStatus
}

export async function resolveAdminProxyCreateContext(
  companyId: unknown,
): Promise<AdminProxyCreateContext | { error: string; status: number }> {
  if (typeof companyId !== 'string' || companyId.trim().length === 0) {
    return { error: 'companyId is required', status: 400 }
  }

  const supabase = createAdminClient()
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, name, status')
    .eq('id', companyId)
    .single()

  if (companyError || !company) {
    return { error: 'Target company not found', status: 404 }
  }

  if (company.status !== 'active') {
    return { error: 'Target company must be active', status: 400 }
  }

  const { data: members, error: membersError } = await supabase
    .from('users')
    .select('id, role, created_at')
    .eq('company_id', company.id)

  if (membersError) {
    console.error('Admin proxy create user lookup failed:', membersError)
    return { error: 'Failed to resolve target company members', status: 500 }
  }

  const actingUser = (members ?? [])
    .slice()
    .sort((left, right) => {
      const leftRank = left.role === 'admin' ? 0 : 1
      const rightRank = right.role === 'admin' ? 0 : 1
      if (leftRank !== rightRank) return leftRank - rightRank
      if (left.created_at !== right.created_at) {
        return left.created_at.localeCompare(right.created_at)
      }
      return left.id.localeCompare(right.id)
    })[0]

  if (!actingUser) {
    return { error: 'Target company has no users', status: 400 }
  }

  return {
    companyId: company.id,
    companyName: company.name,
    actingUserId: actingUser.id,
  }
}

export function logAdminProxyCreateAction(params: {
  admin: AdminJWTPayload
  action: string
  entityType: 'project' | 'job_posting'
  entityId: string
  targetCompanyId: string
  status: AdminProxyCreateStatus | AdminProxyProjectStatus
}) {
  console.log(
    `[ADMIN_ACTION] admin_id=${params.admin.admin_id} action=${params.action} ${params.entityType}_id=${params.entityId} target_company_id=${params.targetCompanyId} status=${params.status} timestamp=${new Date().toISOString()}`,
  )
}
