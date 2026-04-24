import AdminCompanyProfileRevisionsPageClient from '@/components/admin/AdminCompanyProfileRevisionsPageClient'
import {
  getAdminCompanyProfileRevisionsList,
  type AdminCompanyProfileRevisionListItem,
} from '@/lib/admin/company-profile-revisions/data'
import type { CompanyProfileRevisionStatus } from '@/lib/companies/profile-revisions'

export default async function AdminCompanyProfileRevisionsPage() {
  const initialStatus: CompanyProfileRevisionStatus = 'pending_review'
  const initialSearch = ''
  let initialRevisions: AdminCompanyProfileRevisionListItem[] = []
  let initialNextCursor: string | null = null
  let initialError: string | undefined

  try {
    const { revisions, nextCursor } = await getAdminCompanyProfileRevisionsList({
      status: initialStatus,
      search: null,
      cursor: null,
    })
    initialRevisions = revisions
    initialNextCursor = nextCursor
  } catch {
    initialError = '会社情報修正一覧の取得に失敗しました'
  }

  return (
    <AdminCompanyProfileRevisionsPageClient
      initialStatus={initialStatus}
      initialSearch={initialSearch}
      initialRevisions={initialRevisions}
      initialNextCursor={initialNextCursor}
      initialError={initialError}
    />
  )
}
