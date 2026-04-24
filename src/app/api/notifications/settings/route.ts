import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { parseJsonBody } from '@/lib/validations/common'

const notificationSettingsSchema = z.object({
  lineNotificationEnabled: z.boolean({
    error: 'lineNotificationEnabled must be a boolean',
  }),
})

export async function GET(_request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('users')
    .select('line_notification_enabled')
    .eq('id', user.user_id)
    .single()

  if (error || !data) {
    console.error('Failed to fetch notification settings:', error)
    return NextResponse.json(
      { error: 'Failed to fetch notification settings' },
      { status: 500 },
    )
  }

  return NextResponse.json({
    lineNotificationEnabled: data.line_notification_enabled,
  })
}

export async function PATCH(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsedBody = await parseJsonBody(request, notificationSettingsSchema)
  if (!parsedBody.success) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { error } = await supabase
    .from('users')
    .update({ line_notification_enabled: parsedBody.data.lineNotificationEnabled })
    .eq('id', user.user_id)

  if (error) {
    console.error('Failed to update notification settings:', error)
    return NextResponse.json(
      { error: 'Failed to update notification settings' },
      { status: 500 },
    )
  }

  return NextResponse.json({
    lineNotificationEnabled: parsedBody.data.lineNotificationEnabled,
  })
}
