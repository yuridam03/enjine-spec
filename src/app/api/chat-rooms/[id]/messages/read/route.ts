import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId, ID_PREFIXES } from '@/lib/id'
import { validateMarkAsReadInput } from '@/lib/messages/validation'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  const { id: chatRoomId } = await params

  // 1. Auth
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  if (!user.company_id) return NextResponse.json({ error: 'Company membership required' }, { status: 403 })

  if (!isValidPrefixedId(chatRoomId, ID_PREFIXES.chatRoom)) {
    return NextResponse.json({ error: 'Invalid chat room ID' }, { status: 400 })
  }

  // 2. Parse body
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const validated = validateMarkAsReadInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()

  // 3. Participant check
  const { data: chatRoom } = await supabase
    .from('chat_rooms')
    .select('participant_user_ids')
    .eq('id', chatRoomId)
    .single()

  if (!chatRoom) return NextResponse.json({ error: 'Chat room not found' }, { status: 404 })
  if (!(chatRoom.participant_user_ids ?? []).includes(user.user_id)) {
    return NextResponse.json({ error: 'Not a participant' }, { status: 403 })
  }

  // 4. Batch update: mark messages as read
  // Use RPC to execute raw SQL for array_append with conditions
  const { data, error } = await supabase.rpc('mark_messages_as_read', {
    p_chat_room_id: chatRoomId,
    p_user_id: user.user_id,
    p_before_timestamp: validated.beforeTimestamp,
  })

  if (error) {
    console.error('Mark as read failed:', error)
    return NextResponse.json({ error: 'Failed to mark messages as read' }, { status: 500 })
  }

  return NextResponse.json({ updatedCount: data ?? 0 })
}
