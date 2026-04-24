import { timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { logger } from '@/lib/monitoring'
import { checkAllFeedsHealth } from '@/lib/monitoring/feed-health'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripeClient } from '@/lib/stripe/client'

export const runtime = 'nodejs'

type HealthCheckStatus = 'ok' | 'skipped' | 'degraded' | 'unhealthy'

type TimedResult<T extends Record<string, unknown>> = T & {
  latencyMs?: number
  error?: string
}

function verifyBearerToken(
  authHeader: string | null,
  secret: string | undefined,
): boolean {
  if (!authHeader || !secret) return false
  const expected = `Bearer ${secret}`
  if (authHeader.length !== expected.length) return false
  try {
    return timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected))
  } catch {
    return false
  }
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  if (typeof error === 'string' && error.length > 0) {
    return error
  }

  return 'Unknown error'
}

async function withTimeout<T>(
  task: PromiseLike<T>,
  timeoutMs: number,
  timeoutMessage: string,
): Promise<T> {
  return await Promise.race([
    Promise.resolve(task),
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs),
    ),
  ])
}

async function runDatabaseCheck(
  timeoutMs: number,
): Promise<TimedResult<{ status: HealthCheckStatus }>> {
  const startedAt = Date.now()
  try {
    const supabase = createAdminClient()
    const result = await withTimeout<{ data: unknown; error: unknown }>(
      supabase.from('companies').select('id').limit(1),
      timeoutMs,
      'Database check timed out',
    )

    if (result.error) {
      return {
        status: 'unhealthy',
        latencyMs: Date.now() - startedAt,
        error:
          typeof result.error === 'object' &&
          result.error !== null &&
          'message' in result.error
            ? String(
                (result.error as { message?: unknown }).message ??
                  'Database query failed',
              )
            : 'Database query failed',
      }
    }

    return {
      status: 'ok',
      latencyMs: Date.now() - startedAt,
    }
  } catch (error) {
    return {
      status: 'unhealthy',
      latencyMs: Date.now() - startedAt,
      error: toErrorMessage(error),
    }
  }
}

async function runStripeCheck(
  timeoutMs: number,
): Promise<TimedResult<{ status: HealthCheckStatus }>> {
  if (!process.env.STRIPE_SECRET_KEY) {
    return {
      status: 'skipped',
    }
  }

  const startedAt = Date.now()
  try {
    const stripe = getStripeClient()
    await withTimeout(
      stripe.balance.retrieve(),
      timeoutMs,
      'Stripe check timed out',
    )

    return {
      status: 'ok',
      latencyMs: Date.now() - startedAt,
    }
  } catch (error) {
    return {
      status: 'degraded',
      latencyMs: Date.now() - startedAt,
      error: toErrorMessage(error),
    }
  }
}

function environmentPresenceCheck(
  values: Array<string | undefined>,
): TimedResult<{ status: HealthCheckStatus; configured: boolean }> {
  const configured = values.every(value => Boolean(value))
  return {
    status: configured ? 'ok' : 'skipped',
    configured,
  }
}

function resolveOverallStatus(checks: {
  database: { status: HealthCheckStatus }
  stripe: { status: HealthCheckStatus }
  feeds: Record<string, { status: HealthCheckStatus }>
}): 'healthy' | 'degraded' | 'unhealthy' {
  if (checks.database.status === 'unhealthy') {
    return 'unhealthy'
  }

  if (
    checks.stripe.status === 'degraded' ||
    Object.values(checks.feeds).some(check => check.status === 'degraded')
  ) {
    return 'degraded'
  }

  return 'healthy'
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const timestamp = new Date().toISOString()

  if (!verifyBearerToken(authHeader, process.env.CRON_SECRET)) {
    return NextResponse.json({
      status: 'ok',
      timestamp,
    })
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
  const timeoutMs = 5000

  const [database, stripe, feeds] = await Promise.all([
    runDatabaseCheck(timeoutMs),
    runStripeCheck(timeoutMs),
    checkAllFeedsHealth(baseUrl, timeoutMs),
  ])

  const checks = {
    database,
    stripe,
    feeds,
    lineMessaging: environmentPresenceCheck([
      process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN,
    ]),
    sms:
      process.env.SMS_VERIFICATION_BYPASS === 'true'
        ? true
        : environmentPresenceCheck([
            process.env.AWS_REGION,
            process.env.AWS_ACCESS_KEY_ID,
            process.env.AWS_SECRET_ACCESS_KEY,
          ]),
  }

  const status = resolveOverallStatus({
    database,
    stripe,
    feeds,
  })

  if (status === 'unhealthy') {
    logger.error('Health check reported unhealthy status', {
      service: 'health',
      action: 'get_health_status',
      checks,
    })
  } else if (status === 'degraded') {
    logger.warn('Health check reported degraded status', {
      service: 'health',
      action: 'get_health_status',
      checks,
    })
  } else {
    logger.info('Health check reported healthy status', {
      service: 'health',
      action: 'get_health_status',
    })
  }

  return NextResponse.json({
    status,
    timestamp,
    checks,
  })
}
