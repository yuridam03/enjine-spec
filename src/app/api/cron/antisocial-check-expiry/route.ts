import { NextRequest, NextResponse } from 'next/server'
import { logger } from '@/lib/monitoring'
import { checkAllFeedsHealth } from '@/lib/monitoring/feed-health'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotificationsForCompany } from '@/lib/notifications/line-messaging'

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  let notifiedCount = 0
  let expiredCount = 0
  let feedChecks:
    | Awaited<ReturnType<typeof checkAllFeedsHealth>>
    | undefined

  // --- Phase 1: 30-day expiry notification ---
  const now = new Date()
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)

  const { data: expiringCompanies, error: expiringError } = await supabase
    .from('companies')
    .select('id, name, anti_social_check_expires_at')
    .eq('anti_social_check_status', 'verified')
    .gt('anti_social_check_expires_at', now.toISOString())
    .lte('anti_social_check_expires_at', thirtyDaysFromNow.toISOString())

  if (expiringError) {
    logger.error('Failed to query expiring companies', {
      service: 'anti-social-check-expiry',
      action: 'query_expiring_companies',
      error: expiringError,
    })
  }

  if (expiringCompanies && expiringCompanies.length > 0) {
    // Idempotency: check which companies were already notified today (UTC)
    const todayUtcStart = new Date(now.toISOString().split('T')[0] + 'T00:00:00.000Z')
    const companyIds = expiringCompanies.map((c) => c.id)

    const { data: alreadyNotified } = await supabase
      .from('notifications')
      .select('reference_id')
      .eq('type', 'anti_social_expiring')
      .in('reference_id', companyIds)
      .gte('created_at', todayUtcStart.toISOString())

    const notifiedSet = new Set(
      (alreadyNotified ?? []).map((n) => n.reference_id),
    )

    for (const company of expiringCompanies) {
      if (notifiedSet.has(company.id)) continue

      try {
        await createNotificationsForCompany({
          companyId: company.id,
          type: 'anti_social_expiring',
          title: '反社チェック期限通知',
          body: '反社チェックの有効期限が近づいています。更新をお願いします。',
          referenceId: company.id,
        })
        await sendLineNotificationsForCompany(
          company.id,
          'anti_social_expiring',
          {},
        )
        notifiedCount++
      } catch (err) {
        logger.error('Failed to notify expiring company', {
          service: 'anti-social-check-expiry',
          action: 'notify_expiring_company',
          companyId: company.id,
          error: err,
        })
      }
    }
  }

  // --- Phase 2: Expire overdue companies ---
  const { data: expiredCompanies, error: expiredError } = await supabase
    .from('companies')
    .select('id, name, anti_social_check_expires_at')
    .eq('anti_social_check_status', 'verified')
    .lt('anti_social_check_expires_at', now.toISOString())

  if (expiredError) {
    logger.error('Failed to query expired companies', {
      service: 'anti-social-check-expiry',
      action: 'query_expired_companies',
      error: expiredError,
    })
  }

  if (expiredCompanies && expiredCompanies.length > 0) {
    for (const company of expiredCompanies) {
      try {
        const { error: updateError } = await supabase
          .from('companies')
          .update({
            anti_social_check_status: 'none',
            anti_social_check_expires_at: null,
          })
          .eq('id', company.id)

        if (updateError) {
          logger.error('Failed to reset expired company', {
            service: 'anti-social-check-expiry',
            action: 'reset_expired_company',
            companyId: company.id,
            error: updateError,
          })
          continue
        }
        expiredCount++
      } catch (err) {
        logger.error('Failed to expire company', {
          service: 'anti-social-check-expiry',
          action: 'expire_company',
          companyId: company.id,
          error: err,
        })
      }
    }
  }

  try {
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
    feedChecks = await checkAllFeedsHealth(baseUrl)

    for (const [feedName, result] of Object.entries(feedChecks)) {
      if (result.status === 'degraded') {
        logger.error('Feed health check degraded during cron run', {
          service: 'anti-social-check-expiry',
          action: 'check_feed_health',
          feed: feedName,
          ...result,
        })
        continue
      }

      if (result.warning) {
        logger.warn('Feed health check completed with warning', {
          service: 'anti-social-check-expiry',
          action: 'check_feed_health',
          feed: feedName,
          ...result,
        })
        continue
      }

      logger.info('Feed health check completed successfully', {
        service: 'anti-social-check-expiry',
        action: 'check_feed_health',
        feed: feedName,
        jobCount: result.jobCount,
        latencyMs: result.latencyMs,
      })
    }
  } catch (error) {
    logger.error('Feed health check failed during cron run', {
      service: 'anti-social-check-expiry',
      action: 'check_feed_health',
      error,
    })
  }

  logger.info('Anti-social check expiry cron completed', {
    service: 'anti-social-check-expiry',
    action: 'complete_cron_run',
    notifiedCount,
    expiredCount,
  })

  return NextResponse.json({
    notified: notifiedCount,
    expired: expiredCount,
    ...(feedChecks ? { feedChecks } : {}),
  })
}
