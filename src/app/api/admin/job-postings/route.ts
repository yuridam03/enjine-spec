import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { getAdminJobPostingsList } from '@/lib/admin/job-postings/list'
import {
  logAdminProxyCreateAction,
  parseAdminProxyCreateStatus,
  resolveAdminProxyCreateContext,
} from '@/lib/admin/proxy-create'
import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import { validateCreateJobPostingInput } from '@/lib/job-postings/validation'
import { jobPostingRowToResponse, type JobPostingRow } from '@/lib/job-postings/helpers'
import { generateReferenceNumber } from '@/lib/job-postings/reference-number'
import { formatStructuredSalaryDisplay } from '@/lib/job-postings/salary'
import { adminJobPostingsQuerySchema } from '@/lib/validations/admin'
import { parseQuery } from '@/lib/validations/common'

const MAX_REFERENCE_NUMBER_RETRIES = 3

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedQuery = parseQuery(request.nextUrl.searchParams, adminJobPostingsQuerySchema)
  if (!parsedQuery.success) {
    return NextResponse.json({ error: parsedQuery.error }, { status: 400 })
  }

  const { status, query, cursor, limit } = parsedQuery.data

  try {
    const { jobPostings, counts, nextCursor } = await getAdminJobPostingsList({
      status,
      query,
      cursor,
      limit,
    })
    return NextResponse.json({ jobPostings, counts, nextCursor })
  } catch (error) {
    console.error('Admin job posting list failed:', error)
    return NextResponse.json({ error: 'Failed to fetch job postings' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const rawBody = body as Record<string, unknown>
  const requestedStatus = parseAdminProxyCreateStatus(rawBody.status ?? 'draft')
  if (typeof requestedStatus === 'object') {
    return NextResponse.json({ error: requestedStatus.error }, { status: 400 })
  }

  const target = await resolveAdminProxyCreateContext(rawBody.companyId)
  if ('error' in target) {
    return NextResponse.json({ error: target.error }, { status: target.status })
  }

  const { status: _ignoredStatus, companyId: _ignoredCompanyId, ...payload } = rawBody
  const validated = validateCreateJobPostingInput(payload, requestedStatus === 'draft')
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  if (requestedStatus !== 'draft' && (validated.imageUrls?.length ?? 0) < 1) {
    return NextResponse.json({ error: '求人画像を1枚以上追加してください' }, { status: 400 })
  }

  const salaryDisplay =
    validated.salaryType !== undefined
      ? formatStructuredSalaryDisplay({
          salaryType: validated.salaryType,
          salaryMinAmount: validated.salaryMinAmount ?? null,
          salaryMaxAmount: validated.salaryMaxAmount ?? null,
        })
      : ''

  const supabase = createAdminClient()

  for (let attempt = 0; attempt < MAX_REFERENCE_NUMBER_RETRIES; attempt++) {
    const candidate = await generateReferenceNumber()
    const id = generatePrefixedId(ID_PREFIXES.jobPosting)

    const { data: jobPosting, error } = await supabase
      .from('job_postings')
      .insert({
        id,
        company_id: target.companyId,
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
        job_type: validated.jobType ?? (requestedStatus === 'draft' ? '' : 'full_time'),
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
        status: requestedStatus,
        published_at: requestedStatus === 'published' ? new Date().toISOString() : null,
      })
      .select()
      .single()

    if (error) {
      const errorStr = `${error.message ?? ''} ${error.details ?? ''}`
      if (error.code === '23505' && errorStr.includes('reference_number')) {
        continue
      }
      console.error('Admin job posting proxy creation failed:', error)
      return NextResponse.json({ error: 'Failed to create job posting' }, { status: 500 })
    }

    if (jobPosting) {
      logAdminProxyCreateAction({
        admin,
        action: 'job_posting_proxy_create',
        entityType: 'job_posting',
        entityId: jobPosting.id,
        targetCompanyId: target.companyId,
        status: requestedStatus,
      })

      return NextResponse.json(
        { jobPosting: jobPostingRowToResponse(jobPosting as JobPostingRow) },
        { status: 201 },
      )
    }
  }

  console.error('Failed to generate unique reference number for admin job posting proxy create')
  return NextResponse.json({ error: 'Failed to create job posting' }, { status: 500 })
}
