import { NextRequest, NextResponse } from 'next/server'
import { logger } from '@/lib/monitoring'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()

  // urgent → if_timing (2 weeks elapsed)
  const { data: urgentData, error: urgentError } = await supabase
    .from('companies')
    .update({
      receiving_interest: 'if_timing',
      receiving_interest_set_at: new Date().toISOString(),
    })
    .eq('receiving_interest', 'urgent')
    .lt(
      'receiving_interest_set_at',
      new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
    )
    .select('id')

  if (urgentError) {
    logger.error('Urgent receiving-interest decay failed', {
      service: 'receiving-interest-decay',
      action: 'decay_urgent_interest',
      error: urgentError,
    })
  }

  // soon → if_timing (4 weeks elapsed)
  const { data: soonData, error: soonError } = await supabase
    .from('companies')
    .update({
      receiving_interest: 'if_timing',
      receiving_interest_set_at: new Date().toISOString(),
    })
    .eq('receiving_interest', 'soon')
    .lt(
      'receiving_interest_set_at',
      new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString()
    )
    .select('id')

  if (soonError) {
    logger.error('Soon receiving-interest decay failed', {
      service: 'receiving-interest-decay',
      action: 'decay_soon_interest',
      error: soonError,
    })
  }

  const urgentCount = urgentData?.length ?? 0
  const soonCount = soonData?.length ?? 0
  const totalUpdated = urgentCount + soonCount
  logger.info('Receiving interest decay cron completed', {
    service: 'receiving-interest-decay',
    action: 'complete_cron_run',
    totalUpdated,
    urgentCount,
    soonCount,
  })

  return NextResponse.json({
    updated: totalUpdated,
    details: {
      urgent: urgentCount,
      soon: soonCount,
    },
  })
}
