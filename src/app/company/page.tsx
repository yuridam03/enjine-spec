import { redirect } from 'next/navigation'
import { getCurrentUser, getLatestUserRecord } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { companyRowToResponse } from '@/lib/companies/helpers'
import { applyCompanyProfileSnapshotToResponse } from '@/lib/companies/profile-revisions'
import { getCompanyEditableProfileState } from '@/lib/companies/profile-revision-service'
import { CompanyProfile } from '@/components/company/CompanyProfile'

interface CompanyPageProps {
  searchParams?: Promise<{
    notice?: string
  }>
}

export default async function CompanyPage({ searchParams }: CompanyPageProps) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')
  const dbUser = await getLatestUserRecord(user.user_id)
  if (!dbUser?.phone_verified) redirect('/auth/register')
  if (!dbUser.company_id) redirect('/dashboard')
  const resolvedSearchParams = searchParams ? await searchParams : undefined

  const supabase = createAdminClient()
  const { data: company } = await supabase
    .from('companies')
    .select('*')
    .eq('id', dbUser.company_id)
    .single()

  if (!company) redirect('/dashboard')

  const approvedCompany = companyRowToResponse(company)
  const {
    editableSnapshot,
    activeRevisionSummary,
  } = await getCompanyEditableProfileState(supabase, company)
  const companyForDisplay = activeRevisionSummary
    ? applyCompanyProfileSnapshotToResponse(approvedCompany, editableSnapshot)
    : approvedCompany

  return (
    <CompanyProfile
      company={companyForDisplay}
      userRole={dbUser.role}
      notice={resolvedSearchParams?.notice}
      profileRevisionSummary={activeRevisionSummary}
    />
  )
}
