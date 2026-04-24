import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId, ID_PREFIXES } from '@/lib/id'

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; userId: string }> }
) {
  const { id: chatRoomId, userId: targetUserId } = await params

  // 1. Auth
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  if (!user.company_id) return NextResponse.json({ error: 'Company membership required' }, { status: 403 })

  if (!isValidPrefixedId(chatRoomId, ID_PREFIXES.chatRoom)) {
    return NextResponse.json({ error: 'Invalid chat room ID' }, { status: 400 })
  }
  if (!isValidPrefixedId(targetUserId, ID_PREFIXES.user)) {
    return NextResponse.json({ error: 'Invalid user ID' }, { status: 400 })
  }

  const supabase = createAdminClient()

  // 2. Fetch chat room
  const { data: chatRoom } = await supabase
    .from('chat_rooms')
    .select('*')
    .eq('id', chatRoomId)
    .single()

  if (!chatRoom) return NextResponse.json({ error: 'Chat room not found' }, { status: 404 })

  // 3. Caller must be a participant
  if (!(chatRoom.participant_user_ids ?? []).includes(user.user_id)) {
    return NextResponse.json({ error: 'Not a participant' }, { status: 403 })
  }

  // 4. Target must be a participant
  if (!(chatRoom.participant_user_ids ?? []).includes(targetUserId)) {
    return NextResponse.json({ error: 'Target user is not a participant' }, { status: 400 })
  }

  // 5. Get target user's company
  const { data: targetUser } = await supabase
    .from('users')
    .select('company_id')
    .eq('id', targetUserId)
    .single()

  if (!targetUser) {
    return NextResponse.json({ error: 'Target user not found' }, { status: 404 })
  }

  // 6. Caller may only remove members from the same company
  if (user.company_id !== targetUser.company_id) {
    return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
  }

  // 7. Cannot remove the last member of a company
  const companyParticipants = (chatRoom.participant_user_ids ?? []).filter(
    (uid: string) => uid !== targetUserId
  )

  // Check if any remaining participant belongs to the same company
  const { data: remainingUsers } = await supabase
    .from('users')
    .select('id, company_id')
    .in('id', companyParticipants)

  const hasCompanyMember = (remainingUsers ?? []).some(
    (u) => u.company_id === targetUser.company_id
  )

  if (!hasCompanyMember) {
    return NextResponse.json(
      { error: 'Cannot remove the last member of a company from the chat room' },
      { status: 400 }
    )
  }

  // 8. Transactional: remove from both chat_rooms and chat_room_participants
  const { data: newParticipantIds, error: rpcError } = await supabase.rpc(
    'remove_chat_room_participant',
    { p_chat_room_id: chatRoomId, p_user_id: targetUserId }
  )

  if (rpcError) {
    console.error('Participant remove failed:', rpcError)
    return NextResponse.json({ error: 'Failed to remove participant' }, { status: 500 })
  }

  return NextResponse.json({ participantUserIds: newParticipantIds ?? [] })
}
