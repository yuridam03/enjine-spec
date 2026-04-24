import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { logAdminProxyCreateAction, parseAdminProxyProjectStatus } from '@/lib/admin/proxy-create'
import { createAdminClient } from '@/lib/supabase/admin'
import { projectRowToResponse, type ProjectRow } from '@/lib/projects/helpers'
import type { AdminProjectCompanyRow } from '@/lib/admin/projects/helpers'
import type { UpdateProjectInput } from '@/lib/projects/validation'
import { validateUpdateProjectInput } from '@/lib/projects/validation'
import {
  buildProjectUpdateData,
  getMergedProjectForReview,
  validateProjectForReviewTransition,
} from '@/lib/projects/review-transition'
import { projectRowToResponse, type ProjectRow } from '@/lib/projects/helpers'
import { adminRouteIdSchema } from '@/lib/validations/admin'
import { parseRouteParams } from '@/lib/validations/common'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'prj'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const { id } = parsedParams.data
  const supabase = createAdminClient()

  // Fetch project
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single()

  if (projectError || !project) {
    if (projectError && !projectError.message?.includes('no rows') && !projectError.message?.includes('not found')) {
      console.error('Admin project detail fetch failed:', projectError.message)
      return NextResponse.json({ error: 'Failed to fetch project' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  // Fetch company
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, name, address, status, strengths, specialties')
    .eq('id', project.company_id)
    .single()

  if (companyError || !company) {
    console.error('Admin project company fetch failed:', companyError?.message)
    return NextResponse.json({ error: 'Failed to fetch company' }, { status: 500 })
  }

  return NextResponse.json({
    project: {
      ...projectRowToResponse(project as unknown as ProjectRow),
      company: {
        id: company.id,
        name: company.name,
        address: company.address,
        status: company.status,
        strengths: company.strengths,
        specialties: company.specialties,
      } satisfies AdminProjectCompanyRow,
    },
  })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'prj'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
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

  const { status: _ignoredStatus, companyId: _ignoredCompanyId, ...payload } = rawBody
  let validated: UpdateProjectInput = {}
  if (Object.keys(payload).length > 0) {
    const validatedPayload = validateUpdateProjectInput(payload)
    if ('error' in validatedPayload) {
      return NextResponse.json({ error: validatedPayload.error }, { status: 400 })
    }
    validated = validatedPayload
  }

  const { id } = parsedParams.data
  const supabase = createAdminClient()
  const { data: existing, error: fetchError } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (existing.status !== 'draft') {
    return NextResponse.json(
      { error: '管理画面の代理作成では下書きのみ更新できます' },
      { status: 400 },
    )
  }

  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('status')
    .eq('id', existing.company_id)
    .single()

  if (companyError || !company) {
    console.error('Admin project proxy company fetch failed:', companyError)
    return NextResponse.json({ error: 'Failed to verify company status' }, { status: 500 })
  }

  const updateData = buildProjectUpdateData(validated)

  const effectiveStartDate = (updateData.start_date as string) ?? existing.start_date
  const effectiveEndDate = (updateData.end_date as string) ?? existing.end_date
  if (effectiveEndDate < effectiveStartDate) {
    return NextResponse.json(
      { error: 'endDate must be on or after startDate' },
      { status: 400 },
    )
  }

  if (requestedStatus !== 'draft') {
    const validationError = validateProjectForReviewTransition(
      getMergedProjectForReview(existing as ProjectRow, updateData),
      company.status,
    )
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 })
    }
  }

  updateData.status = requestedStatus

  const { data: updated, error: updateError } = await supabase
    .from('projects')
    .update(updateData)
    .eq('id', id)
    .eq('status', 'draft')
    .select()
    .single()

  if (updateError || !updated) {
    console.error('Admin project proxy update failed:', updateError)
    return NextResponse.json(
      { error: 'Failed to update project (status may have changed)' },
      { status: 409 },
    )
  }

  logAdminProxyCreateAction({
    admin,
    action: 'project_proxy_finalize',
    entityType: 'project',
    entityId: id,
    targetCompanyId: existing.company_id,
    status: requestedStatus,
  })

  return NextResponse.json({ project: projectRowToResponse(updated as ProjectRow) })
}
