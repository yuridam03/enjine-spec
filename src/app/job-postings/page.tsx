import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { jobPostingRowToResponse } from '@/lib/job-postings/helpers'
import type { JobPostingRow } from '@/lib/job-postings/helpers'
import { JobPostingList } from '@/components/job-postings/JobPostingList'

export default async function JobPostingsPage() {
  const user = await getCurrentUser()
  if (!user || !user.phone_verified || !user.company_id) {
    redirect('/auth/login')
  }

  const supabase = createAdminClient()

  // Fetch company status for provisional check
  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (!company) redirect('/dashboard')

  // Fetch all job postings for this company
  const { data: jobPostings } = await supabase
    .from('job_postings')
    .select('*')
    .eq('company_id', user.company_id)
    .order('updated_at', { ascending: false })

  return (
    <JobPostingList
      jobPostings={((jobPostings as JobPostingRow[]) ?? []).map((jobPosting) =>
        jobPostingRowToResponse(jobPosting)
      )}
      companyStatus={company.status}
    />
  )
}
