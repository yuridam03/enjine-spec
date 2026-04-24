import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { jobPostingRowToResponse } from '@/lib/job-postings/helpers'
import {
  notifyAdminsOfJobPostingSubmission,
  validateJobPostingForReviewTransition,
} from '@/lib/job-postings/review-transition'
import type { JobPostingRow } from '@/lib/job-postings/helpers'

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: RouteContext) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'jpst')) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // Company status check
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (companyError || !company) {
    console.error('Company fetch failed:', companyError)
    return NextResponse.json({ error: 'Failed to verify company status' }, { status: 500 })
  }
  // Fetch job posting + ownership check
  const { data: existing, error: fetchError } = await supabase
    .from('job_postings')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }
  if (existing.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Status check: only draft can be submitted
  if (existing.status !== 'draft') {
    return NextResponse.json(
      { error: '下書き状態の求人のみ提出できます' },
      { status: 400 }
    )
  }

  // Validate all required fields are present
  const validationError = validateJobPostingForReviewTransition(
    existing as Record<string, unknown>,
    company.status,
  )
  if (validationError) {
    const status = validationError === '本登録企業のみ求人を提出できます' ? 403 : 400
    return NextResponse.json({ error: validationError }, { status })
  }

  // Optimistic lock: draft → under_review
  const { data: updated, error: updateError } = await supabase
    .from('job_postings')
    .update({ status: 'under_review' })
    .eq('id', id)
    .eq('status', 'draft')
    .select()
    .single()

  if (updateError || !updated) {
    console.error('Job posting submit failed:', updateError)
    return NextResponse.json(
      { error: 'Failed to submit job posting (status may have changed)' },
      { status: 500 }
    )
  }

  // Fire-and-forget: notify admins about new submission
  notifyAdminsOfJobPostingSubmission(updated.title, id)

  return NextResponse.json({
    jobPosting: jobPostingRowToResponse(updated as JobPostingRow),
  })
}
