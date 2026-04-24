import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotification } from '@/lib/notifications/line-messaging'
import { processReferralOnApproval } from '@/lib/companies/referral-service'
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

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'cmp'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  const { id } = parsedParams.data
  const supabase = createAdminClient()

  // Fetch current company
  const { data: company, error: fetchError } = await supabase
    .from('companies')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !company) {
    if (fetchError && !fetchError.message?.includes('no rows') && !fetchError.message?.includes('not found')) {
      console.error('Admin company fetch failed:', fetchError.message)
      return NextResponse.json({ error: 'Failed to fetch company' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  if (company.status !== 'provisional') {
    return NextResponse.json(
      { error: 'Company is not in provisional status' },
      { status: 400 }
    )
  }

  // Update with optimistic lock
  const { data: updated, error: updateError } = await supabase
    .from('companies')
    .update({ status: 'active', rejection_reason: null, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'provisional')
    .select()
    .single()

  if (updateError) {
    console.error('Admin company approve update failed:', updateError.message)
    return NextResponse.json({ error: 'Failed to update company' }, { status: 500 })
  }
  if (!updated) {
    return NextResponse.json(
      { error: 'Company is not in provisional status' },
      { status: 400 }
    )
  }

  // Fire-and-forget: notifications
  createNotificationsForCompany({
    companyId: id,
    type: 'company_approved',
    title: '企業承認のお知らせ',
    body: '貴社の登録が承認されました。全機能をご利用いただけます。',
    referenceId: id,
  }).catch(() => {})

  // Fire-and-forget: LINE notifications for all company users
  const { data: users } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', id)

  if (users && users.length > 0) {
    for (const user of users) {
      sendLineNotification(user.id, 'company_approved', {}).catch(() => {})
    }
  }

  // Fire-and-forget: process referral count + badge + referrer notifications
  processReferralOnApproval(id).catch(() => {})

  return NextResponse.json({
    company: { id: updated.id, name: updated.name, status: updated.status },
  })
}
