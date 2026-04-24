import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { JobPostingForm } from '@/components/job-postings/JobPostingForm'
import { isJobPostingAiDraftConfigured } from '@/lib/ai/job-posting-description-draft'
import { buildCompanyBusinessSummary } from '@/lib/job-postings/company-business-summary'

export default async function NewJobPostingPage() {
  const user = await getCurrentUser()
  if (!user || !user.phone_verified || !user.company_id) {
    redirect('/auth/login')
  }

  const supabase = createAdminClient()

  // Check company status — provisional companies cannot create job postings
  const { data: company } = await supabase
    .from('companies')
    .select('status, specialties, strengths, business_category_large_codes, business_category_small_codes')
    .eq('id', user.company_id)
    .single()

  if (!company || company.status !== 'active') {
    redirect('/job-postings')
  }

  const companyBusinessSummary = buildCompanyBusinessSummary({
    businessCategoryLargeCodes: company.business_category_large_codes,
    businessCategorySmallCodes: company.business_category_small_codes,
    specialties: company.specialties,
    strengths: company.strengths,
  })

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-xl font-bold text-stone-900">求人作成</h1>
      <JobPostingForm
        mode="create"
        enableAiDescriptionDraft={isJobPostingAiDraftConfigured()}
        companyBusinessSummary={companyBusinessSummary}
      />
    </div>
  )
}
