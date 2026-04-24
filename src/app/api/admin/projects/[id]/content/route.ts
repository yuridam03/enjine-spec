import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin, type AdminJWTPayload } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { validateUpdateProjectInput } from '@/lib/projects/validation'
import { projectRowToResponse, type ProjectRow } from '@/lib/projects/helpers'
import { buildProjectUpdateData } from '@/lib/projects/review-transition'
import { adminRouteIdSchema } from '@/lib/validations/admin'
import { parseRouteParams } from '@/lib/validations/common'

function logAdminProjectContentEdit(_admin: AdminJWTPayload, projectId: string) {
  console.log(
    `[ADMIN_ACTION] admin_id=${_admin.admin_id} action=project_content_edit project_id=${projectId} timestamp=${new Date().toISOString()}`,
  )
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

  const validated = validateUpdateProjectInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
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

  if (validated.listingPaused !== undefined && existing.status !== 'published') {
    return NextResponse.json(
      { error: 'listingPaused は公開中の案件のみ変更できます' },
      { status: 400 },
    )
  }

  if (validated.status === 'closed') {
    const contentKeys = Object.keys(validated).filter((k) => k !== 'status')
    if (contentKeys.length > 0) {
      return NextResponse.json(
        { error: 'Cannot update content and close at the same time' },
        { status: 400 },
      )
    }
    if (existing.status !== 'published') {
      return NextResponse.json(
        { error: 'Only published projects can be closed' },
        { status: 400 },
      )
    }
    const { data: updated, error: updateError } = await supabase
      .from('projects')
      .update({ status: 'closed' })
      .eq('id', id)
      .eq('status', 'published')
      .select()
      .single()
    if (updateError || !updated) {
      return NextResponse.json(
        { error: 'Failed to close project' },
        { status: 500 },
      )
    }
    logAdminProjectContentEdit(admin, id)
    return NextResponse.json({ project: projectRowToResponse(updated as ProjectRow) })
  }

  const currentStatus = existing.status
  const updateData = buildProjectUpdateData(validated)
  if (validated.listingPaused !== undefined) {
    updateData.listing_paused = validated.listingPaused
  }

  const effectiveStartDate = (updateData.start_date as string) ?? existing.start_date
  const effectiveEndDate = (updateData.end_date as string) ?? existing.end_date
  if (effectiveEndDate < effectiveStartDate) {
    return NextResponse.json(
      { error: 'endDate must be on or after startDate' },
      { status: 400 },
    )
  }

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json(
      { error: 'At least one field is required for update' },
      { status: 400 },
    )
  }

  const { data: updated, error: updateError } = await supabase
    .from('projects')
    .update(updateData)
    .eq('id', id)
    .eq('status', currentStatus)
    .select()
    .single()

  if (updateError || !updated) {
    return NextResponse.json(
      { error: 'Failed to update project (status may have changed)' },
      { status: 409 },
    )
  }

  logAdminProjectContentEdit(admin, id)
  return NextResponse.json({ project: projectRowToResponse(updated as ProjectRow) })
}
