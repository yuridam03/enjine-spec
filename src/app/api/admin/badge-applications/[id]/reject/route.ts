import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { rejectBadgeApplication } from '@/lib/badges/service'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotificationsForCompany } from '@/lib/notifications/line-messaging'
import { BADGE_TYPE_LABELS } from '@/lib/badges/helpers'
import type { BadgeType } from '@/types/domain'

// ── POST /api/admin/badge-applications/[id]/reject ───────────────────────

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  // Parse body
  let body: { rejectionReason?: string; adminNotes?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  if (!body.rejectionReason || typeof body.rejectionReason !== 'string' || body.rejectionReason.trim() === '') {
    return NextResponse.json({ error: 'rejectionReason is required' }, { status: 400 })
  }

  // Fetch application for notification context
  const supabase = createAdminClient()
  const { data: application } = await supabase
    .from('badge_applications')
    .select('company_id, badge_type')
    .eq('id', id)
    .single()

  try {
    await rejectBadgeApplication({
      applicationId: id,
      adminId: admin.admin_id,
      rejectionReason: body.rejectionReason.trim(),
      adminNotes: body.adminNotes,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to reject'
    if (message.includes('not found')) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 })
    }
    if (message.includes('not in a reviewable status') || message.includes('already processed')) {
      return NextResponse.json({ error: message }, { status: 409 })
    }
    console.error('Badge application rejection failed:', err)
    return NextResponse.json({ error: message }, { status: 500 })
  }

  // Fire-and-forget: notifications
  if (application) {
    const badgeLabel = BADGE_TYPE_LABELS[application.badge_type as BadgeType] ?? application.badge_type

    createNotificationsForCompany({
      companyId: application.company_id,
      type: 'badge_application_rejected',
      title: 'バッジ申請が差し戻されました',
      body: `${badgeLabel}バッジの申請が差し戻されました。理由: ${body.rejectionReason}`,
      referenceId: id,
    }).catch(() => {})

    sendLineNotificationsForCompany(
      application.company_id,
      'badge_application_rejected',
      { badgeType: badgeLabel, reason: body.rejectionReason },
    ).catch(() => {})
  }

  return NextResponse.json({ success: true })
}
