import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId, ID_PREFIXES } from '@/lib/id'
import { chatRoomDetailToResponse } from '@/lib/messages/helpers'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: chatRoomId } = await params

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

  // 2. Validate chat room ID
  if (!isValidPrefixedId(chatRoomId, ID_PREFIXES.chatRoom)) {
    return NextResponse.json({ error: 'Invalid chat room ID' }, { status: 400 })
  }

  const supabase = createAdminClient()

  // 3. Fetch chat room
  const { data: chatRoom, error: chatRoomError } = await supabase
    .from('chat_rooms')
    .select('id, project_id, company_ids, participant_user_ids, created_at, messaging_closed_at')
    .eq('id', chatRoomId)
    .single()

  if (chatRoomError || !chatRoom) {
    return NextResponse.json({ error: 'Chat room not found' }, { status: 404 })
  }

  // 4. Participant check
  if (!(chatRoom.participant_user_ids ?? []).includes(user.user_id)) {
    return NextResponse.json({ error: 'Not a participant of this chat room' }, { status: 403 })
  }

  // 5. Fetch related data
  const companyIds = chatRoom.company_ids ?? []
  const participantUserIds = chatRoom.participant_user_ids ?? []

  const [projectRes, companiesRes, usersRes] = await Promise.all([
    supabase.from('projects').select('title').eq('id', chatRoom.project_id).single(),
    supabase.from('companies').select('id, name, logo_url').in('id', companyIds),
    supabase.from('users').select('id, display_name, avatar_url, company_id').in('id', participantUserIds),
  ])

  const projectTitle = projectRes.data?.title ?? 'Unknown'
  const companyMap = new Map(
    (companiesRes.data ?? []).map((c) => [c.id, { name: c.name, logoUrl: c.logo_url }])
  )

  const companies = companyIds.map((cid: string) => ({
    id: cid,
    name: companyMap.get(cid)?.name ?? 'Unknown',
    logoUrl: companyMap.get(cid)?.logoUrl ?? null,
  }))

  const participants = (usersRes.data ?? []).map((u) => ({
    id: u.id,
    displayName: u.display_name,
    avatarUrl: u.avatar_url,
    companyId: u.company_id ?? '',
    companyName: u.company_id ? (companyMap.get(u.company_id)?.name ?? 'Unknown') : 'Unknown',
  }))

  const { data: pendingClosure } = await supabase
    .from('chat_room_closure_requests')
    .select('id, requester_company_id')
    .eq('chat_room_id', chatRoomId)
    .eq('status', 'pending')
    .maybeSingle()

  const closureState = {
    pendingRequestId: pendingClosure?.id ?? null,
    requesterCompanyId: pendingClosure?.requester_company_id ?? null,
  }

  const messagingClosedAt =
    (chatRoom as { messaging_closed_at?: string | null }).messaging_closed_at ?? null

  return NextResponse.json({
    chatRoom: chatRoomDetailToResponse(
      chatRoom,
      projectTitle,
      companies,
      participants,
      closureState,
      messagingClosedAt
    ),
  })
}
