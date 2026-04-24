import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotification } from '@/lib/notifications/line-messaging'
import { adminRouteIdSchema } from '@/lib/validations/admin'
import { parseRouteParams } from '@/lib/validations/common'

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

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'asc'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Check not found' }, { status: 404 })
  }

  const { id } = parsedParams.data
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
  const expiresAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000)

  const { data: updated, error: updateError } = await supabase
    .from('anti_social_checks')
    .update({
      status: 'approved',
      reviewed_by_admin_id: admin.admin_id,
      reviewed_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq('id', id)
    .eq('status', 'paid')
    .select()
    .single()

  if (updateError) {
    console.error('Admin antisocial-check approve update failed:', updateError.message)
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
      anti_social_check_status: 'verified',
      anti_social_check_expires_at: expiresAt.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq('id', check.company_id)
    .single()

  if (companyUpdateError) {
    console.error('Admin antisocial-check approve: company update failed:', companyUpdateError.message)
    return NextResponse.json({ error: 'Failed to update company status' }, { status: 500 })
  }

  const expiresAtFormatted = expiresAt.toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })

  // Fire-and-forget: notifications
  createNotificationsForCompany({
    companyId: check.company_id,
    type: 'company_approved',
    title: '反社チェック認証完了',
    body: `反社チェックが承認されました。「NO反社」バッジがプロフィールに表示されます。有効期限: ${expiresAtFormatted}`,
    referenceId: id,
  }).catch(() => {})

  // Fire-and-forget: LINE notifications for all company users
  const { data: users, error: usersError } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', check.company_id)

  if (usersError) {
    console.error('Admin antisocial-check approve: users fetch failed:', usersError.message)
  } else if (users && users.length > 0) {
    for (const user of users) {
      sendLineNotification(user.id, 'company_approved', { expiresAt: expiresAtFormatted }).catch(() => {})
    }
  }

  return NextResponse.json({
    check: {
      id: updated.id,
      status: updated.status,
      expiresAt: updated.expires_at,
    },
  })
}
