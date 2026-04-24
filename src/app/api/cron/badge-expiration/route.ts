import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotificationsForCompany } from '@/lib/notifications/line-messaging'
import { BADGE_TYPE_LABELS } from '@/lib/badges/helpers'
import { onAllBadgesExpired } from '@/lib/badges/billing-hooks'
import { getCompanyBadgeSummary } from '@/lib/badges/service'
import type { BadgeType } from '@/types/domain'

const GRACE_PERIOD_DAYS = 30

function verifyBearerToken(authHeader: string | null, secret: string | undefined): boolean {
  if (!authHeader || !secret) return false
  const expected = `Bearer ${secret}`
  if (authHeader.length !== expected.length) return false
  try {
    return timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected))
  } catch {
    return false
  }
}

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (!verifyBearerToken(authHeader, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const now = new Date()
  let expiredCount = 0
  let notifiedCount = 0
  let removedCount = 0

  // ── Phase 1: Mark verified badges with past expires_at as 'expired' ──

  const { data: expiredBadges, error: expiredError } = await supabase
    .from('company_badges')
    .select('id, company_id, badge_type, status, expires_at, metadata')
    .eq('status', 'verified')
    .not('expires_at', 'is', null)
    .lt('expires_at', now.toISOString())

  if (expiredError) {
    console.error('Failed to query expired badges:', expiredError)
  }

  if (expiredBadges && expiredBadges.length > 0) {
    for (const badge of expiredBadges) {
      try {
        await supabase
          .from('company_badges')
          .update({
            status: 'expired',
            updated_at: now.toISOString(),
          })
          .eq('id', badge.id)
          .eq('status', 'verified')
          .single()
        expiredCount++
      } catch (err) {
        console.error(`Failed to expire badge ${badge.id}:`, err)
      }
    }
  }

  // ── Phase 2: 30-day expiry notification ──────────────────────────────

  const thirtyDaysFromNow = new Date(now.getTime() + GRACE_PERIOD_DAYS * 86400000)

  const { data: expiringBadges, error: expiringError } = await supabase
    .from('company_badges')
    .select('id, company_id, badge_type, status, expires_at, metadata')
    .eq('status', 'verified')
    .not('expires_at', 'is', null)
    .gt('expires_at', now.toISOString())
    .lte('expires_at', thirtyDaysFromNow.toISOString())

  if (expiringError) {
    console.error('Failed to query expiring badges:', expiringError)
  }

  if (expiringBadges && expiringBadges.length > 0) {
    const todayUtc = now.toISOString().split('T')[0]

    for (const badge of expiringBadges) {
      // Idempotency: skip if already notified (send once per badge, not daily)
      const metadata = (badge.metadata as Record<string, unknown>) ?? {}
      if (metadata.expiry_notification_sent === true) continue

      try {
        const expiresAt = new Date(badge.expires_at as string)
        const daysLeft = Math.ceil((expiresAt.getTime() - now.getTime()) / 86400000)
        const badgeLabel = BADGE_TYPE_LABELS[badge.badge_type as BadgeType] ?? badge.badge_type

        await createNotificationsForCompany({
          companyId: badge.company_id as string,
          type: 'badge_expiring',
          title: 'バッジの有効期限が近づいています',
          body: `${badgeLabel}バッジの有効期限が ${daysLeft} 日後に切れます。更新をお願いします`,
          referenceId: badge.id as string,
        })

        await sendLineNotificationsForCompany(
          badge.company_id as string,
          'badge_expiring',
          { badgeType: badgeLabel, daysLeft: String(daysLeft) },
        )

        // Record notification sent flag in metadata (one-time, not daily)
        await supabase
          .from('company_badges')
          .update({
            metadata: { ...metadata, expiry_notification_sent: true, expiry_notification_date: todayUtc },
            updated_at: now.toISOString(),
          })
          .eq('id', badge.id)
          .single()

        notifiedCount++
      } catch (err) {
        console.error(`Failed to notify for badge ${badge.id}:`, err)
      }
    }
  }

  // ── Phase 3: Remove badges past grace period ─────────────────────────

  const gracePeriodEnd = new Date(now.getTime() - GRACE_PERIOD_DAYS * 86400000)

  const { data: removableBadges, error: removableError } = await supabase
    .from('company_badges')
    .select('id, company_id, badge_type, status, expires_at, metadata')
    .eq('status', 'expired')
    .not('expires_at', 'is', null)
    .lt('expires_at', gracePeriodEnd.toISOString())

  if (removableError) {
    console.error('Failed to query removable badges:', removableError)
  }

  if (removableBadges && removableBadges.length > 0) {
    for (const badge of removableBadges) {
      try {
        await supabase
          .from('company_badges')
          .update({
            status: 'none',
            verified_at: null,
            expires_at: null,
            metadata: {},
            updated_at: now.toISOString(),
          })
          .eq('id', badge.id)
          .eq('status', 'expired')
          .single()
        removedCount++

        // Billing hook: check if all badges are now expired/removed
        try {
          const { hasAnyVerified } = await getCompanyBadgeSummary(badge.company_id as string)
          if (!hasAnyVerified) {
            await onAllBadgesExpired(badge.company_id as string)
          }
        } catch (hookErr) {
          console.error(`Billing hook failed for company ${badge.company_id}:`, hookErr)
        }
      } catch (err) {
        console.error(`Failed to remove badge ${badge.id}:`, err)
      }
    }
  }

  const processed = expiredCount + notifiedCount + removedCount

  console.log(
    `Badge expiration cron: expired=${expiredCount}, notified=${notifiedCount}, removed=${removedCount}`,
  )

  return NextResponse.json({
    processed,
    expired: expiredCount,
    notified: notifiedCount,
    removed: removedCount,
  })
}
