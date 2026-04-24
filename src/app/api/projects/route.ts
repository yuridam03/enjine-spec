import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { validateCreateProjectInput } from '@/lib/projects/validation'
import { projectRowToResponse } from '@/lib/projects/helpers'
import type { ProjectRow } from '@/lib/projects/helpers'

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

  // Company status check (Req 4.7: provisional companies cannot create any projects)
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
    return NextResponse.json({ error: '本登録企業のみ案件を投稿できます' }, { status: 403 })
  }

  // Input validation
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

  const validated = validateCreateProjectInput(body, isDraft)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // DB INSERT — draft fields use defaults for NOT NULL columns
  const { data: project, error } = await supabase
    .from('projects')
    .insert({
      company_id: user.company_id,
      created_by_user_id: user.user_id,
      title: validated.title,
      description: validated.description ?? '',
      required_job_categories: validated.requiredJobCategories ?? [],
      required_headcount: validated.requiredHeadcount ?? 1,
      location: validated.location ?? '',
      start_date: validated.startDate ?? '1970-01-01',
      end_date: validated.endDate ?? '1970-01-01',
      recruitment_deadline: validated.recruitmentDeadline ?? null,
      building_type: validated.buildingType ?? null,
      construction_scope_new_or_renovation:
        validated.constructionScopeNewOrRenovation ?? null,
      construction_scope_private_or_public:
        validated.constructionScopePrivateOrPublic ?? null,
      payment_schedule: validated.paymentSchedule ?? null,
      compensation: validated.compensation ?? '',
      attachments: [],
      required_qualifications: validated.requiredQualifications ?? [],
      required_experience_years: validated.requiredExperienceYears ?? null,
      status,
    })
    .select()
    .single()

  if (error || !project) {
    console.error('Project creation failed:', error)
    return NextResponse.json({ error: 'Failed to create project' }, { status: 500 })
  }

  return NextResponse.json(
    { project: projectRowToResponse(project as ProjectRow) },
    { status: 201 }
  )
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
    .from('projects')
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

  const { data: projects, error } = await query

  if (error) {
    console.error('Projects fetch failed:', error)
    return NextResponse.json({ error: 'Failed to fetch projects' }, { status: 500 })
  }

  return NextResponse.json({
    projects: ((projects as ProjectRow[]) ?? []).map(projectRowToResponse),
  })
}
