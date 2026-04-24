import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { getAdminProjectsList } from '@/lib/admin/projects/list'
import {
  logAdminProxyCreateAction,
  parseAdminProxyProjectStatus,
  resolveAdminProxyCreateContext,
} from '@/lib/admin/proxy-create'
import { createAdminClient } from '@/lib/supabase/admin'
import { validateCreateProjectInput } from '@/lib/projects/validation'
import { projectRowToResponse, type ProjectRow } from '@/lib/projects/helpers'
import { adminProjectsQuerySchema } from '@/lib/validations/admin'
import { parseQuery } from '@/lib/validations/common'

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedQuery = parseQuery(request.nextUrl.searchParams, adminProjectsQuerySchema)
  if (!parsedQuery.success) {
    return NextResponse.json({ error: parsedQuery.error }, { status: 400 })
  }

  const { status, query, cursor, limit } = parsedQuery.data

  try {
    const { projects, counts, nextCursor } = await getAdminProjectsList({
      status,
      query,
      cursor,
      limit,
    })
    return NextResponse.json({ projects, counts, nextCursor })
  } catch (error) {
    console.error('Admin project list failed:', error)
    return NextResponse.json({ error: 'Failed to fetch projects' }, { status: 500 })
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
  const requestedStatus = parseAdminProxyProjectStatus(rawBody.status ?? 'draft')
  if (typeof requestedStatus === 'object') {
    return NextResponse.json({ error: requestedStatus.error }, { status: 400 })
  }

  const target = await resolveAdminProxyCreateContext(rawBody.companyId)
  if ('error' in target) {
    return NextResponse.json({ error: target.error }, { status: target.status })
  }

  const { status: _ignoredStatus, companyId: _ignoredCompanyId, ...payload } = rawBody
  const validated = validateCreateProjectInput(payload, requestedStatus === 'draft')
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data: project, error } = await supabase
    .from('projects')
    .insert({
      company_id: target.companyId,
      created_by_user_id: target.actingUserId,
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
      status: requestedStatus,
    })
    .select()
    .single()

  if (error || !project) {
    console.error('Admin project proxy creation failed:', error)
    return NextResponse.json({ error: 'Failed to create project' }, { status: 500 })
  }

  logAdminProxyCreateAction({
    admin,
    action: 'project_proxy_create',
    entityType: 'project',
    entityId: project.id,
    targetCompanyId: target.companyId,
    status: requestedStatus,
  })

  return NextResponse.json(
    { project: projectRowToResponse(project as ProjectRow) },
    { status: 201 },
  )
}
