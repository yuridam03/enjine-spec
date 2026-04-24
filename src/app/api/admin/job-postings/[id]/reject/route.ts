import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { adminRejectBodySchema, adminRouteIdSchema } from '@/lib/validations/admin'
import { parseJsonBody, parseRouteParams } from '@/lib/validations/common'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedBody = await parseJsonBody(request, adminRejectBodySchema)
  if (!parsedBody.success) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 })
  }

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'jpst'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  const { id } = parsedParams.data
  const { reason } = parsedBody.data
  const supabase = createAdminClient()

  // Fetch current job posting
  const { data: jobPosting, error: fetchError } = await supabase
    .from('job_postings')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !jobPosting) {
    if (fetchError && !fetchError.message?.includes('no rows') && !fetchError.message?.includes('not found')) {
      console.error('Admin job posting fetch failed:', fetchError.message)
      return NextResponse.json({ error: 'Failed to fetch job posting' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  if (jobPosting.status !== 'under_review') {
    return NextResponse.json(
      { error: 'Job posting is not in under_review status' },
      { status: 400 }
    )
  }

  // Update with optimistic lock
  const { data: updated, error: updateError } = await supabase
    .from('job_postings')
    .update({
      status: 'rejected',
      rejection_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('status', 'under_review')
    .select()
    .maybeSingle()

  if (updateError) {
    console.error('Admin job posting reject update failed:', updateError.message)
    return NextResponse.json({ error: 'Failed to update job posting' }, { status: 500 })
  }
  if (!updated) {
    return NextResponse.json(
      { error: '求人のステータスが変更されています。再読み込みしてください。' },
      { status: 409 }
    )
  }

  console.log(`[ADMIN_ACTION] admin_id=${admin.admin_id} action=reject job_posting_id=${id} reason="${reason}" timestamp=${new Date().toISOString()}`)

  // Fire-and-forget: notifications
  createNotificationsForCompany({
    companyId: jobPosting.company_id,
    type: 'job_posting_rejected',
    title: '求人が差し戻されました',
    body: `「${jobPosting.title}」が差し戻されました。理由: ${reason}`,
    referenceId: jobPosting.id,
  }).catch((err) => {
    console.error('Failed to send job posting rejection notifications:', err)
  })

  return NextResponse.json({
    jobPosting: {
      id: updated.id,
      title: updated.title,
      status: updated.status,
      rejectionReason: updated.rejection_reason,
    },
  })
}
