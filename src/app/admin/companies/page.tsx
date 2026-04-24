import AdminCompaniesPageClient from '@/components/admin/AdminCompaniesPageClient'
import type { AdminCompanyListItem } from '@/lib/admin/companies/list'
import { getAdminCompaniesList } from '@/lib/admin/companies/list'

export default async function AdminCompaniesPage() {
  const initialStatus = 'provisional'
  const initialSearch = ''
  let initialCompanies: AdminCompanyListItem[] = []
  let initialNextCursor: string | null = null
  let initialError: string | undefined

  try {
    const { companies, nextCursor } = await getAdminCompaniesList({
      status: initialStatus,
      search: null,
      cursor: null,
    })
    initialCompanies = companies
    initialNextCursor = nextCursor
  } catch {
    initialError = '企業一覧の取得に失敗しました'
  }

  return (
    <AdminCompaniesPageClient
      initialStatus={initialStatus}
      initialSearch={initialSearch}
      initialCompanies={initialCompanies}
      initialNextCursor={initialNextCursor}
      initialError={initialError}
    />
  )
}
