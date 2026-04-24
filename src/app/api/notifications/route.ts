import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { notificationRowToResponse } from '@/lib/notifications/helpers'

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { searchParams } = request.nextUrl
  const limitParam = parseInt(searchParams.get('limit') ?? '20', 10)
  const limit = Math.min(Math.max(isNaN(limitParam) ? 20 : limitParam, 1), 50)
  const cursor = searchParams.get('cursor')
  const unreadOnly = searchParams.get('unreadOnly') === 'true'

  const supabase = createAdminClient()
  let query = supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.user_id)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1)

  if (unreadOnly) {
    query = query.eq('is_read', false)
  }

  if (cursor) {
    const separatorIndex = cursor.lastIndexOf('|')
    if (separatorIndex > 0) {
      const cursorDate = cursor.slice(0, separatorIndex)
      const cursorId = cursor.slice(separatorIndex + 1)
      if (cursorDate && cursorId) {
        query = query.or(`created_at.lt.${cursorDate},and(created_at.eq.${cursorDate},id.lt.${cursorId})`)
      }
    }
  }

  const { data: notifications, error } = await query

  if (error) {
    console.error('Notifications fetch failed:', error)
    return NextResponse.json({ error: 'Failed to fetch notifications' }, { status: 500 })
  }

  const hasMore = (notifications?.length ?? 0) > limit
  const items = (notifications ?? []).slice(0, limit)
  const lastItem = items[items.length - 1]
  const nextCursor = hasMore && lastItem
    ? `${lastItem.created_at}|${lastItem.id}`
    : null

  return NextResponse.json({
    notifications: items.map(notificationRowToResponse),
    nextCursor,
  })
}
