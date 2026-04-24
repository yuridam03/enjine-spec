import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  // 1. Auth
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  if (!user.company_id) return NextResponse.json({ error: 'Company membership required' }, { status: 403 })

  const supabase = createAdminClient()

  // 2. Get all chat rooms user participates in
  const { data: chatRooms, error: chatRoomsError } = await supabase
    .from('chat_rooms')
    .select('id')
    .contains('participant_user_ids', [user.user_id])

  if (chatRoomsError) {
    console.error('Failed to fetch chat rooms:', chatRoomsError)
    return NextResponse.json({ error: 'Failed to fetch unread count' }, { status: 500 })
  }

  if (!chatRooms || chatRooms.length === 0) {
    return NextResponse.json({ unreadCount: 0 })
  }

  const chatRoomIds = chatRooms.map((r) => r.id)

  // 3. Get participant join times
  const { data: participantRows, error: participantRowsError } = await supabase
    .from('chat_room_participants')
    .select('chat_room_id, joined_at')
    .eq('user_id', user.user_id)
    .in('chat_room_id', chatRoomIds)

  if (participantRowsError) {
    console.error('Failed to fetch chat room participants:', participantRowsError)
    return NextResponse.json({ error: 'Failed to fetch unread count' }, { status: 500 })
  }

  const joinMap = new Map(
    (participantRows ?? []).map((p) => [p.chat_room_id, p.joined_at])
  )

  const rpcRoomIds: string[] = []
  const rpcJoinedAts: string[] = []

  for (const roomId of chatRoomIds) {
    const joinedAt = joinMap.get(roomId)
    if (!joinedAt) continue
    rpcRoomIds.push(roomId)
    rpcJoinedAts.push(joinedAt)
  }

  if (rpcRoomIds.length === 0) {
    return NextResponse.json({ unreadCount: 0 })
  }

  // Count unread messages across all rooms in one RPC call.
  const { data: unreadCount, error } = await supabase.rpc('count_unread_messages', {
    p_user_id: user.user_id,
    p_room_ids: rpcRoomIds,
    p_joined_ats: rpcJoinedAts,
  })

  if (error) {
    console.error('Failed to count unread messages:', error)
    return NextResponse.json({ error: 'Failed to fetch unread count' }, { status: 500 })
  }

  return NextResponse.json({ unreadCount: Number(unreadCount ?? 0) })
}
