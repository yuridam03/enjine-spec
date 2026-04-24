import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { validateUpdateProjectInput } from '@/lib/projects/validation'
import { projectRowToResponse } from '@/lib/projects/helpers'
import { projectDetailToResponse } from '@/lib/projects/search'
import {
  buildProjectUpdateData,
  getMergedProjectForReview,
  hasProjectContentDiff,
  PROJECT_EDIT_ERROR_CODES,
  validateProjectForReviewTransition,
  type ProjectEditResult,
} from '@/lib/projects/review-transition'
import type { ProjectRow } from '@/lib/projects/helpers'

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: RouteContext) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'prj')) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: project, error } = await supabase
    .from('projects')
    .select(
      '*, company:companies(id, name, address, strengths, specialties, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, anti_social_check_expires_at, referral_badge, business_category_large_codes, business_category_small_codes, website_url, service_area_prefectures)',
    )
    .eq('id', id)
    .single()

  if (error || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const isOwnProject = user.company_id && user.company_id === project.company_id

  // Own company: all statuses allowed
  // Other company / no company: only published (and not listing-paused)
  if (!isOwnProject && (project.status !== 'published' || project.listing_paused)) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  return NextResponse.json({
    project: projectDetailToResponse(project as Record<string, unknown>),
  })
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'prj')) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // Fetch project + ownership check
  const { data: existing, error: fetchError } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (existing.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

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
  if (company.status === 'suspended') {
    return NextResponse.json({ error: 'Company is suspended' }, { status: 403 })
  }

  // Input validation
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

  if (validated.listingPaused !== undefined && existing.status !== 'published') {
    return NextResponse.json(
      { error: 'listingPaused は公開中の案件のみ変更できます' },
      { status: 400 },
    )
  }

  const currentStatus = existing.status

  // Close operation (published → closed)
  if (validated.status === 'closed') {
    const contentFields = Object.keys(validated).filter(k => k !== 'status')
    if (contentFields.length > 0) {
      return NextResponse.json(
        { error: 'Cannot update content and close at the same time' },
        { status: 400 }
      )
    }
    if (currentStatus !== 'published') {
      return NextResponse.json(
        { error: 'Only published projects can be closed' },
        { status: 400 }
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
      console.error('Project close failed:', updateError)
      return NextResponse.json({ error: 'Failed to close project' }, { status: 500 })
    }
    return NextResponse.json({ project: projectRowToResponse(updated as ProjectRow) })
  }

  // Content update: only draft / rejected / published can be edited
  if (currentStatus !== 'draft' && currentStatus !== 'rejected' && currentStatus !== 'published') {
    return NextResponse.json(
      { error: 'この案件は編集できません' },
      { status: 400 }
    )
  }

  const updateData = buildProjectUpdateData(validated)
  if (validated.listingPaused !== undefined) {
    updateData.listing_paused = validated.listingPaused
  }

  const updateDataForContentDiff = { ...updateData }
  delete updateDataForContentDiff.listing_paused

  // Date consistency check (partial update)
  const effectiveStartDate = (updateData.start_date as string) ?? existing.start_date
  const effectiveEndDate = (updateData.end_date as string) ?? existing.end_date
  if (effectiveEndDate < effectiveStartDate) {
    return NextResponse.json(
      { error: 'endDate must be on or after startDate' },
      { status: 400 }
    )
  }

  const hasContentDiff = hasProjectContentDiff(existing as ProjectRow, updateDataForContentDiff)

  if (currentStatus === 'published' && !hasContentDiff && validated.listingPaused === undefined) {
    return NextResponse.json({
      project: projectRowToResponse(existing as ProjectRow),
      editResult: 'noop' satisfies ProjectEditResult,
    })
  }

  if (currentStatus === 'published' && hasContentDiff) {
    const validationError = validateProjectForReviewTransition(
      getMergedProjectForReview(existing as ProjectRow, updateData),
      company.status,
    )
    if (validationError) {
      return NextResponse.json(
        {
          error: validationError,
          errorCode: PROJECT_EDIT_ERROR_CODES.validationFailed,
        },
        { status: 400 },
      )
    }

    updateData.status = 'under_review'
  }

  // Reset rejected project to draft on edit (plan: rejected → draft)
  if (currentStatus === 'rejected') {
    updateData.status = 'draft'
    updateData.rejection_reason = null
  }

  // Optimistic lock update
  const { data: updated, error: updateError } = await supabase
    .from('projects')
    .update(updateData)
    .eq('id', id)
    .eq('status', currentStatus)
    .select()
    .single()

  if (updateError || !updated) {
    console.error('Project update failed:', updateError)
    return NextResponse.json(
      {
        error: 'Failed to update project (status may have changed)',
        errorCode: PROJECT_EDIT_ERROR_CODES.statusChanged,
      },
      { status: currentStatus === 'published' ? 409 : 500 }
    )
  }

  return NextResponse.json({
    project: projectRowToResponse(updated as ProjectRow),
    editResult:
      currentStatus === 'published'
        ? ('resubmitted' satisfies ProjectEditResult)
        : ('saved' satisfies ProjectEditResult),
  })
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'prj')) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // Fetch project + ownership check
  const { data: existing, error: fetchError } = await supabase
    .from('projects')
    .select('id, company_id, status')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (existing.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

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
  if (company.status === 'suspended') {
    return NextResponse.json({ error: 'Company is suspended' }, { status: 403 })
  }

  // DB DELETE
  const { error: deleteError } = await supabase
    .from('projects')
    .delete()
    .eq('id', id)

  if (deleteError) {
    console.error('Project deletion failed:', deleteError)
    return NextResponse.json({ error: 'Failed to delete project' }, { status: 500 })
  }

  return new NextResponse(null, { status: 204 })
}
