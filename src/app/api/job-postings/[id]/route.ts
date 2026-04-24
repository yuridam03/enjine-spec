import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { validateUpdateJobPostingInput } from '@/lib/job-postings/validation'
import { jobPostingRowToResponse } from '@/lib/job-postings/helpers'
import {
  buildJobPostingUpdateData,
  getMergedJobPostingForReview,
  hasJobPostingAssetPayload,
  JOB_POSTING_EDIT_ERROR_CODES,
  notifyAdminsOfJobPostingSubmission,
  validateJobPostingForReviewTransition,
  type JobPostingEditResult,
} from '@/lib/job-postings/review-transition'
import type { JobPostingRow } from '@/lib/job-postings/helpers'

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: RouteContext) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'jpst')) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  const supabase = createAdminClient()
  const { data: jobPosting, error } = await supabase
    .from('job_postings')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !jobPosting) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  // Own company: all statuses. Other: only published
  const isOwn = user.company_id && user.company_id === jobPosting.company_id
  if (!isOwn && jobPosting.status !== 'published') {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  return NextResponse.json({
    jobPosting: jobPostingRowToResponse(jobPosting as JobPostingRow),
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
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id } = await params
  if (!isValidPrefixedId(id, 'jpst')) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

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
  // Only draft / rejected / published can be edited
  const currentStatus = existing.status
  if (currentStatus !== 'draft' && currentStatus !== 'rejected' && currentStatus !== 'published') {
    return NextResponse.json(
      { error: 'この求人は編集できません' },
      { status: 400 }
    )
  }

  // Parse and validate input
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const validated = validateUpdateJobPostingInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  let built
  try {
    built = buildJobPostingUpdateData(existing as JobPostingRow, validated)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '給与情報を確認してください' },
      { status: 400 },
    )
  }
  const { updateData, userVisibleChanged } = built

  if (currentStatus === 'published' && hasJobPostingAssetPayload(updateData)) {
    return NextResponse.json(
      {
        error: '公開中の求人画像はこの画面から変更できません',
        errorCode: JOB_POSTING_EDIT_ERROR_CODES.publishedAssetEditUnsupported,
      },
      { status: 400 },
    )
  }

  if (currentStatus === 'published' && !userVisibleChanged) {
    return NextResponse.json({
      jobPosting: jobPostingRowToResponse(existing as JobPostingRow),
      editResult: 'noop' satisfies JobPostingEditResult,
    })
  }

  if (currentStatus === 'published' && userVisibleChanged) {
    const validationError = validateJobPostingForReviewTransition(
      getMergedJobPostingForReview(existing as JobPostingRow, updateData),
      company.status,
    )
    if (validationError) {
      return NextResponse.json(
        {
          error: validationError,
          errorCode: JOB_POSTING_EDIT_ERROR_CODES.validationFailed,
        },
        { status: validationError === '本登録企業のみ求人を提出できます' ? 403 : 400 },
      )
    }

    updateData.status = 'under_review'
  }

  // Reset rejected → draft on edit (clear rejection_reason)
  if (currentStatus === 'rejected') {
    updateData.status = 'draft'
    updateData.rejection_reason = null
  }

  // Optimistic lock update
  const { data: updated, error: updateError } = await supabase
    .from('job_postings')
    .update(updateData)
    .eq('id', id)
    .eq('status', currentStatus)
    .select()
    .single()

  if (updateError || !updated) {
    console.error('Job posting update failed:', updateError)
    return NextResponse.json(
      {
        error: 'Failed to update job posting (status may have changed)',
        errorCode: JOB_POSTING_EDIT_ERROR_CODES.statusChanged,
      },
      { status: currentStatus === 'published' ? 409 : 500 }
    )
  }

  if (currentStatus === 'published' && updateData.status === 'under_review') {
    notifyAdminsOfJobPostingSubmission(updated.title, id).catch((error) => {
      console.error('Failed to notify admins for published job posting resubmission:', error)
    })
  }

  return NextResponse.json({
    jobPosting: jobPostingRowToResponse(updated as JobPostingRow),
    editResult:
      currentStatus === 'published'
        ? ('resubmitted' satisfies JobPostingEditResult)
        : ('saved' satisfies JobPostingEditResult),
  })
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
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

  // Fetch job posting + ownership check
  const { data: existing, error: fetchError } = await supabase
    .from('job_postings')
    .select('id, company_id, status')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }
  if (existing.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Only draft can be deleted
  if (existing.status !== 'draft') {
    return NextResponse.json(
      { error: '下書き状態の求人のみ削除できます' },
      { status: 400 }
    )
  }

  // DB DELETE
  const { error: deleteError } = await supabase
    .from('job_postings')
    .delete()
    .eq('id', id)

  if (deleteError) {
    console.error('Job posting deletion failed:', deleteError)
    return NextResponse.json({ error: 'Failed to delete job posting' }, { status: 500 })
  }

  return new NextResponse(null, { status: 204 })
}
