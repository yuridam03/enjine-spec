import { redirect, notFound } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { jobPostingRowToResponse } from '@/lib/job-postings/helpers'
import type { JobPostingRow } from '@/lib/job-postings/helpers'
import { JobPostingDetail } from '@/components/job-postings/JobPostingDetail'
import { isJobPostingAiDraftConfigured } from '@/lib/ai/job-posting-description-draft'

interface PageProps {
  params: Promise<{ id: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function JobPostingDetailPage({ params, searchParams }: PageProps) {
  const user = await getCurrentUser()
  if (!user || !user.phone_verified) {
    redirect('/auth/login')
  }
  const rawSearchParams = searchParams ? await searchParams : {}
  const notice =
    typeof rawSearchParams.notice === 'string' ? rawSearchParams.notice : null

  const { id } = await params
  if (!isValidPrefixedId(id, 'jpst')) {
    notFound()
  }

  const supabase = createAdminClient()
  const { data: jobPosting, error } = await supabase
    .from('job_postings')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !jobPosting) {
    notFound()
  }

  // Management page: only own company can view
  if (!user.company_id || user.company_id !== jobPosting.company_id) {
    notFound()
  }

  const { data: company } = await supabase
    .from('companies')
    .select('business_category_large_codes, business_category_small_codes')
    .eq('id', jobPosting.company_id)
    .single()

  return (
    <JobPostingDetail
      jobPosting={jobPostingRowToResponse(jobPosting as JobPostingRow, {
        companyBusinessCategoryLargeCodes: company?.business_category_large_codes ?? [],
        companyBusinessCategorySmallCodes: company?.business_category_small_codes ?? [],
      })}
      enableAiDescriptionDraft={isJobPostingAiDraftConfigured()}
      notice={notice}
    />
  )
}
