import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { approveBadgeApplication } from '@/lib/badges/service'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotificationsForCompany } from '@/lib/notifications/line-messaging'
import { BADGE_TYPE_LABELS } from '@/lib/badges/helpers'
import { BADGE_TYPE_CONFIGS } from '@/lib/badges/form-configs'
import type { BadgeType, NewBadgeType } from '@/types/domain'

// ── POST /api/admin/badge-applications/[id]/approve ──────────────────────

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
  let body: {
    adminNotes?: string
    expiresInDays?: number
    expiresAt?: string
    metadata?: Record<string, unknown>
  } = {}
  try {
    body = await request.json()
  } catch {
    // Empty body is OK
  }

  // Fetch application for notification context + registry fallback
  const supabase = createAdminClient()
  const { data: application } = await supabase
    .from('badge_applications')
    .select('company_id, badge_type, form_data')
    .eq('id', id)
    .single()

  // Registry-based defaults: when the request body omits expiration/metadata,
  // fall back to BADGE_TYPE_CONFIGS for the badge type (e.g. CCUS → 365 days + buildMetadata).
  const typeConfig = application
    ? BADGE_TYPE_CONFIGS[application.badge_type as NewBadgeType]
    : undefined

  const resolvedExpiresInDays =
    body.expiresInDays ?? (body.expiresAt ? undefined : typeConfig?.expiresInDays ?? undefined)

  const resolvedMetadata =
    body.metadata ??
    (typeConfig?.buildMetadata && application?.form_data
      ? typeConfig.buildMetadata(application.form_data as Record<string, unknown>)
      : undefined)

  try {
    await approveBadgeApplication({
      applicationId: id,
      adminId: admin.admin_id,
      adminNotes: body.adminNotes,
      expiresInDays: resolvedExpiresInDays ?? undefined,
      expiresAt: body.expiresAt,
      metadata: resolvedMetadata,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to approve'
    if (message.includes('not found')) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 })
    }
    if (message.includes('not in a reviewable status') || message.includes('already processed')) {
      return NextResponse.json({ error: message }, { status: 409 })
    }
    console.error('Badge application approval failed:', err)
    return NextResponse.json({ error: message }, { status: 500 })
  }

  // Fire-and-forget: notifications
  if (application) {
    const badgeLabel = BADGE_TYPE_LABELS[application.badge_type as BadgeType] ?? application.badge_type

    createNotificationsForCompany({
      companyId: application.company_id,
      type: 'badge_application_approved',
      title: 'バッジ申請が承認されました',
      body: `${badgeLabel}バッジが承認されました。プロフィールに表示されます。`,
      referenceId: id,
    }).catch(() => {})

    sendLineNotificationsForCompany(
      application.company_id,
      'badge_application_approved',
      { badgeType: badgeLabel },
    ).catch(() => {})
  }

  return NextResponse.json({ success: true })
}
