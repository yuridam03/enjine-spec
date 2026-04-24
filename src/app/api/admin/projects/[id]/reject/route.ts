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

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'prj'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const { id } = parsedParams.data
  const { reason } = parsedBody.data
  const supabase = createAdminClient()

  // Fetch current project
  const { data: project, error: fetchError } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !project) {
    if (fetchError && !fetchError.message?.includes('no rows') && !fetchError.message?.includes('not found')) {
      console.error('Admin project fetch failed:', fetchError.message)
      return NextResponse.json({ error: 'Failed to fetch project' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  if (project.status !== 'under_review') {
    return NextResponse.json(
      { error: 'Project is not in under_review status' },
      { status: 400 }
    )
  }

  // Update with optimistic lock (maybeSingle: 0 rows = null, not error)
  const { data: updated, error: updateError } = await supabase
    .from('projects')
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
    console.error('Admin project reject update failed:', updateError.message)
    return NextResponse.json({ error: 'Failed to update project' }, { status: 500 })
  }
  if (!updated) {
    return NextResponse.json(
      { error: '案件のステータスが変更されています。再読み込みしてください。' },
      { status: 409 }
    )
  }

  console.log(`[ADMIN_ACTION] admin_id=${admin.admin_id} action=reject project_id=${id} reason="${reason}" timestamp=${new Date().toISOString()}`)

  // Fire-and-forget: notifications
  createNotificationsForCompany({
    companyId: project.company_id,
    type: 'project_rejected',
    title: '案件が差し戻されました',
    body: `「${project.title}」が差し戻されました。理由: ${reason}`,
    referenceId: project.id,
  }).catch(() => {})

  return NextResponse.json({
    project: {
      id: updated.id,
      title: updated.title,
      status: updated.status,
      rejectionReason: updated.rejection_reason,
    },
  })
}
