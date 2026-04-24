import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import { validateCreateJobPostingInput } from '@/lib/job-postings/validation'
import { jobPostingRowToResponse } from '@/lib/job-postings/helpers'
import { generateReferenceNumber } from '@/lib/job-postings/reference-number'
import { createNotificationsForAdmins } from '@/lib/job-postings/notifications'
import { formatStructuredSalaryDisplay } from '@/lib/job-postings/salary'
import type { JobPostingRow } from '@/lib/job-postings/helpers'

const MAX_REFERENCE_NUMBER_RETRIES = 3

export async function POST(request: NextRequest) {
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

  const supabase = createAdminClient()

  // Company status check: only active companies can create job postings
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (companyError || !company) {
    console.error('Company fetch failed:', companyError)
    return NextResponse.json({ error: 'Failed to verify company status' }, { status: 500 })
  }
  if (company.status !== 'active') {
    return NextResponse.json({ error: '本登録企業のみ求人を作成できます' }, { status: 403 })
  }

  // Parse request body
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  // Determine status from body
  const rawBody = body as Record<string, unknown>
  const requestedStatus = rawBody.status
  if (requestedStatus !== undefined && requestedStatus !== 'draft' && requestedStatus !== 'under_review') {
    return NextResponse.json({ error: 'status must be draft or under_review' }, { status: 400 })
  }
  const isDraft = requestedStatus === 'draft'
  const status = isDraft ? 'draft' : 'under_review'

  const validated = validateCreateJobPostingInput(body, isDraft)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const salaryDisplay =
    validated.salaryType !== undefined
      ? formatStructuredSalaryDisplay({
          salaryType: validated.salaryType,
          salaryMinAmount: validated.salaryMinAmount ?? null,
          salaryMaxAmount: validated.salaryMaxAmount ?? null,
        })
      : ''

  // Generate reference number with retry on UNIQUE conflict
  for (let attempt = 0; attempt < MAX_REFERENCE_NUMBER_RETRIES; attempt++) {
    const candidate = await generateReferenceNumber()
    const id = generatePrefixedId(ID_PREFIXES.jobPosting)

    const { data: jobPosting, error } = await supabase
      .from('job_postings')
      .insert({
        id,
        company_id: user.company_id,
        reference_number: candidate,
        title: validated.title,
        description: validated.description ?? '',
        state: validated.state ?? '',
        city: validated.city ?? '',
        station: validated.station ?? null,
        salary: salaryDisplay,
        salary_type: validated.salaryType ?? null,
        salary_min_amount: validated.salaryMinAmount ?? null,
        salary_max_amount: validated.salaryMaxAmount ?? null,
        job_type: validated.jobType ?? (isDraft ? '' : 'full_time'),
        benefits: validated.benefits ?? '',
        insurance: validated.insurance ?? '',
        prevent_smoke: validated.preventSmoke ?? '',
        working_hours: validated.workingHours ?? '',
        holiday: validated.holiday ?? '',
        contract_period: validated.contractPeriod ?? '',
        requirements: validated.requirements ?? null,
        headcount: validated.headcount ?? null,
        education: validated.education ?? null,
        trial_period: validated.trialPeriod ?? null,
        business_contents: validated.businessContents ?? null,
        job_information: validated.jobInformation ?? null,
        image_urls: validated.imageUrls ?? [],
        status,
      })
      .select()
      .single()

    if (error) {
      // Check if it's a UNIQUE constraint violation on reference_number
      const errorStr = `${error.message ?? ''} ${error.details ?? ''}`
      if (error.code === '23505' && errorStr.includes('reference_number')) {
        continue // retry
      }
      console.error('Job posting creation failed:', error)
      return NextResponse.json({ error: 'Failed to create job posting' }, { status: 500 })
    }

    if (jobPosting) {
      // Notify admins when created directly as under_review
      if (status === 'under_review') {
        createNotificationsForAdmins({
          type: 'job_posting_submitted',
          title: '求人掲載依頼が提出されました',
          body: `「${jobPosting.title}」の審査をお願いします`,
          referenceId: id,
        }).catch(() => {})
      }
      return NextResponse.json(
        { jobPosting: jobPostingRowToResponse(jobPosting as JobPostingRow) },
        { status: 201 }
      )
    }
  }

  console.error('Failed to generate unique reference number after retries')
  return NextResponse.json({ error: 'Failed to create job posting' }, { status: 500 })
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const supabase = createAdminClient()
  let query = supabase
    .from('job_postings')
    .select('*')
    .eq('company_id', user.company_id)
    .order('updated_at', { ascending: false })

  // Optional status filter
  const { searchParams } = request.nextUrl
  const statusFilter = searchParams.get('status')
  const validStatuses = ['draft', 'under_review', 'published', 'rejected', 'closed']
  if (statusFilter && validStatuses.includes(statusFilter)) {
    query = query.eq('status', statusFilter)
  }

  const { data: jobPostings, error } = await query

  if (error) {
    console.error('Job postings fetch failed:', error)
    return NextResponse.json({ error: 'Failed to fetch job postings' }, { status: 500 })
  }

  return NextResponse.json({
    jobPostings: ((jobPostings as JobPostingRow[]) ?? []).map((jobPosting) =>
      jobPostingRowToResponse(jobPosting)
    ),
  })
}
