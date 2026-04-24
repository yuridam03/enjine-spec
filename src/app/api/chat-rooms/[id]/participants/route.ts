import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId, ID_PREFIXES } from '@/lib/id'
import { validateAddParticipantInput } from '@/lib/messages/validation'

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

  const validated = validateAddParticipantInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()

  // 3. Fetch chat room
  const { data: chatRoom } = await supabase
    .from('chat_rooms')
    .select('*')
    .eq('id', chatRoomId)
    .single()

  if (!chatRoom) return NextResponse.json({ error: 'Chat room not found' }, { status: 404 })

  // 4. Caller must be a participant
  if (!(chatRoom.participant_user_ids ?? []).includes(user.user_id)) {
    return NextResponse.json({ error: 'Not a participant' }, { status: 403 })
  }

  // 5. Target user must not already be a participant
  if ((chatRoom.participant_user_ids ?? []).includes(validated.userId)) {
    return NextResponse.json({ error: 'User is already a participant' }, { status: 409 })
  }

  // 6. Target user must belong to one of the chat room's companies
  const { data: targetUser } = await supabase
    .from('users')
    .select('id, company_id, role')
    .eq('id', validated.userId)
    .single()

  if (!targetUser || !targetUser.company_id) {
    return NextResponse.json({ error: 'Target user not found' }, { status: 404 })
  }

  if (!(chatRoom.company_ids ?? []).includes(targetUser.company_id)) {
    return NextResponse.json({ error: 'Target user must belong to a company in this chat room' }, { status: 400 })
  }

  // 7. Caller must be admin or same company as target
  if (user.role !== 'admin' && user.company_id !== targetUser.company_id) {
    return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
  }

  // 8. Transactional: update chat_rooms.participant_user_ids + chat_room_participants
  const { data: newParticipantIds, error: rpcError } = await supabase.rpc(
    'add_chat_room_participant',
    { p_chat_room_id: chatRoomId, p_user_id: validated.userId }
  )

  if (rpcError) {
    console.error('Participant add failed:', rpcError)
    return NextResponse.json({ error: 'Failed to add participant' }, { status: 500 })
  }

  return NextResponse.json({ participantUserIds: newParticipantIds ?? [] })
}
