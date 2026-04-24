import { createAdminClient } from '@/lib/supabase/admin'
import type { CompanyRow } from '@/lib/companies/helpers'
import {
  buildCompanyProfileRevisionSummary,
  buildCompanyProfileSnapshotFromRow,
  buildCompanySnapshotVersion,
  buildRevisionSnapshotVersion,
  normalizeCompanyProfileSnapshot,
  type CompanyProfileRevisionRow,
  type CompanyProfileRevisionSummary,
  type CompanyProfileSnapshot,
} from '@/lib/companies/profile-revisions'

type AdminClient = ReturnType<typeof createAdminClient>

async function fetchLatestCompanyProfileRevisionByStatus(
  supabase: AdminClient,
  companyId: string,
  status: 'pending_review' | 'rejected',
): Promise<CompanyProfileRevisionRow | null> {
  const query = (supabase as unknown as {
    from: (table: string) => {
      select: (columns: string) => {
        eq: (column: string, value: string) => {
          eq: (column: string, value: string) => {
            is: (column: string, value: null) => {
              order: (column: string, options: { ascending: boolean }) => {
                limit: (limit: number) => Promise<{ data: unknown[] | null; error: { message?: string } | null }>
              }
            }
            order: (column: string, options: { ascending: boolean }) => {
              limit: (limit: number) => Promise<{ data: unknown[] | null; error: { message?: string } | null }>
            }
          }
        }
      }
    }
  }).from('company_profile_revisions')

  let builder = query
    .select('*')
    .eq('company_id', companyId)
    .eq('status', status)

  if (status === 'rejected') {
    const { data, error } = await builder
      .is('overlay_dismissed_at', null)
      .order('created_at', { ascending: false })
      .limit(1)

    if (error) {
      throw new Error(error.message ?? 'Failed to fetch company profile revision')
    }

    return (data?.[0] as CompanyProfileRevisionRow | undefined) ?? null
  }

  const { data, error } = await builder
    .order('created_at', { ascending: false })
    .limit(1)

  if (error) {
    throw new Error(error.message ?? 'Failed to fetch company profile revision')
  }

  return (data?.[0] as CompanyProfileRevisionRow | undefined) ?? null
}

export async function getCompanyEditableProfileState(
  supabase: AdminClient,
  company: CompanyRow,
): Promise<{
  approvedSnapshot: CompanyProfileSnapshot
  editableSnapshot: CompanyProfileSnapshot
  editableSnapshotVersion: string
  activeRevisionSummary: CompanyProfileRevisionSummary | null
  pendingRevision: CompanyProfileRevisionRow | null
  latestRejectedRevision: CompanyProfileRevisionRow | null
}> {
  const approvedSnapshot = buildCompanyProfileSnapshotFromRow(company)
  const [pendingRevision, latestRejectedRevision] = await Promise.all([
    fetchLatestCompanyProfileRevisionByStatus(supabase, company.id, 'pending_review'),
    fetchLatestCompanyProfileRevisionByStatus(supabase, company.id, 'rejected'),
  ])

  const activeRevision = pendingRevision ?? latestRejectedRevision

  if (!activeRevision) {
    return {
      approvedSnapshot,
      editableSnapshot: approvedSnapshot,
      editableSnapshotVersion: buildCompanySnapshotVersion(company.profile_base_hash),
      activeRevisionSummary: null,
      pendingRevision: null,
      latestRejectedRevision: null,
    }
  }

  return {
    approvedSnapshot,
    editableSnapshot: normalizeCompanyProfileSnapshot(activeRevision.proposed_profile_json),
    editableSnapshotVersion: buildRevisionSnapshotVersion(
      activeRevision.id,
      activeRevision.revision_version,
    ),
    activeRevisionSummary: buildCompanyProfileRevisionSummary(activeRevision),
    pendingRevision,
    latestRejectedRevision,
  }
}
