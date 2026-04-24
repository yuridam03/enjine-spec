import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  chatRoomListItemToResponse,
  sortChatRoomsByLatestActivity,
  type LastMessageInfo,
} from '@/lib/messages/helpers'

export async function GET() {
  // 1. Auth check
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const supabase = createAdminClient()

  // 2. Get chat rooms where user is a participant
  const { data: chatRooms, error: chatRoomsError } = await supabase
    .from('chat_rooms')
    .select('*')
    .contains('participant_user_ids', [user.user_id])

  if (chatRoomsError) {
    console.error('Failed to fetch chat rooms:', chatRoomsError)
    return NextResponse.json({ error: 'Failed to fetch chat rooms' }, { status: 500 })
  }

  if (!chatRooms || chatRooms.length === 0) {
    return NextResponse.json({ chatRooms: [] })
  }

  // 3. Gather project IDs and company IDs
  const projectIds = [...new Set(chatRooms.map((r) => r.project_id))]
  const allCompanyIds = [...new Set(chatRooms.flatMap((r) => r.company_ids ?? []))]
  const chatRoomIds = chatRooms.map((r) => r.id)

  // 4. Fetch projects, companies, participant join times in parallel
  const [projectsRes, companiesRes, participantsRes] = await Promise.all([
    supabase.from('projects').select('id, title').in('id', projectIds),
    supabase.from('companies').select('id, name').in('id', allCompanyIds),
    supabase.from('chat_room_participants').select('*').eq('user_id', user.user_id).in('chat_room_id', chatRoomIds),
  ])

  const projectMap = new Map((projectsRes.data ?? []).map((p) => [p.id, p.title]))
  const companyMap = new Map((companiesRes.data ?? []).map((c) => [c.id, c.name]))
  const participantJoinMap = new Map(
    (participantsRes.data ?? []).map((p) => [p.chat_room_id, p.joined_at])
  )

  // 5. For each chat room, get last message and unread count
  const chatRoomResponses = await Promise.all(
    chatRooms.map(async (room) => {
      const joinedAt = participantJoinMap.get(room.id)

      // Last message
      const { data: lastMsgRows } = await supabase
        .from('messages')
        .select('content, sender_user_id, attachment_urls, created_at')
        .eq('chat_room_id', room.id)
        .order('created_at', { ascending: false })
        .limit(1)

      let lastMessage: LastMessageInfo | null = null
      if (lastMsgRows && lastMsgRows.length > 0) {
        const msg = lastMsgRows[0]
        // Get sender display name
        const { data: sender } = await supabase
          .from('users')
          .select('display_name')
          .eq('id', msg.sender_user_id)
          .single()

        lastMessage = {
          content: msg.content,
          senderUserId: msg.sender_user_id,
          senderDisplayName: sender?.display_name ?? 'Unknown',
          createdAt: msg.created_at,
          hasAttachment: (msg.attachment_urls ?? []).length > 0,
        }
      }

      // Unread count (messages after joined_at, not read by user)
      let unreadCount = 0
      if (joinedAt) {
        const { count } = await supabase
          .from('messages')
          .select('id', { count: 'exact', head: true })
          .eq('chat_room_id', room.id)
          .gte('created_at', joinedAt)
          .not('read_by_user_ids', 'cs', `{${user.user_id}}`)

        unreadCount = count ?? 0
      }

      const companyNames = (room.company_ids ?? []).map(
        (cid: string) => companyMap.get(cid) ?? 'Unknown'
      )

      return chatRoomListItemToResponse(
        room,
        projectMap.get(room.project_id) ?? 'Unknown',
        companyNames,
        lastMessage,
        unreadCount
      )
    })
  )

  return NextResponse.json({
    chatRooms: sortChatRoomsByLatestActivity(chatRoomResponses),
  })
}
