import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotification } from '@/lib/notifications/line-messaging'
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

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'asc'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Check not found' }, { status: 404 })
  }

  const { id } = parsedParams.data
  const { reason } = parsedBody.data
  const supabase = createAdminClient()

  // Fetch current check
  const { data: check, error: fetchError } = await supabase
    .from('anti_social_checks')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !check) {
    if (fetchError && !fetchError.message?.includes('no rows') && !fetchError.message?.includes('not found')) {
      console.error('Admin antisocial-check fetch failed:', fetchError.message)
      return NextResponse.json({ error: 'Failed to fetch check' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Check not found' }, { status: 404 })
  }

  if (check.status !== 'paid') {
    return NextResponse.json(
      { error: 'この申請は既に処理されています' },
      { status: 400 }
    )
  }

  // Update with optimistic lock
  const now = new Date()

  const { data: updated, error: updateError } = await supabase
    .from('anti_social_checks')
    .update({
      status: 'rejected',
      reviewed_by_admin_id: admin.admin_id,
      reviewed_at: now.toISOString(),
      rejection_reason: reason,
      updated_at: now.toISOString(),
    })
    .eq('id', id)
    .eq('status', 'paid')
    .select()
    .single()

  if (updateError) {
    console.error('Admin antisocial-check reject update failed:', updateError.message)
    return NextResponse.json({ error: 'Failed to update check' }, { status: 500 })
  }
  if (!updated) {
    return NextResponse.json(
      { error: 'この申請は既に処理されています' },
      { status: 400 }
    )
  }

  // Update companies table
  const { error: companyUpdateError } = await supabase
    .from('companies')
    .update({
      anti_social_check_status: 'failed',
      updated_at: now.toISOString(),
    })
    .eq('id', check.company_id)
    .single()

  if (companyUpdateError) {
    console.error('Admin antisocial-check reject: company update failed:', companyUpdateError.message)
    return NextResponse.json({ error: 'Failed to update company status' }, { status: 500 })
  }

  // Fire-and-forget: notifications
  createNotificationsForCompany({
    companyId: check.company_id,
    type: 'company_rejected',
    title: '反社チェック不合格',
    body: `反社チェックが不合格となりました。理由: ${reason}`,
    referenceId: id,
  }).catch(() => {})

  // Fire-and-forget: LINE notifications
  const { data: users, error: usersError } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', check.company_id)

  if (usersError) {
    console.error('Admin antisocial-check reject: users fetch failed:', usersError.message)
  } else if (users && users.length > 0) {
    for (const user of users) {
      sendLineNotification(user.id, 'company_rejected', { reason }).catch(() => {})
    }
  }

  return NextResponse.json({
    check: {
      id: updated.id,
      status: updated.status,
      rejectionReason: updated.rejection_reason,
    },
  })
}
