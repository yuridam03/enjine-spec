import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId, ID_PREFIXES } from '@/lib/id'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  const { id: chatRoomId } = await params

  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: '電話番号の認証が必要です' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: '会社への所属が必要です' }, { status: 403 })
  }

  if (!isValidPrefixedId(chatRoomId, ID_PREFIXES.chatRoom)) {
    return NextResponse.json({ error: 'Invalid chat room ID' }, { status: 400 })
  }

  const supabase = createAdminClient()

  const { data: chatRoom } = await supabase
    .from('chat_rooms')
    .select('participant_user_ids, company_ids, messaging_closed_at')
    .eq('id', chatRoomId)
    .single()

  if (!chatRoom) return NextResponse.json({ error: 'チャットルームが見つかりません' }, { status: 404 })
  if (!(chatRoom.participant_user_ids ?? []).includes(user.user_id)) {
    return NextResponse.json({ error: 'このチャットルームに参加していません' }, { status: 403 })
  }

  if (chatRoom.messaging_closed_at) {
    return NextResponse.json({ error: 'このトークルームはすでに終了しています' }, { status: 400 })
  }

  const companyIds = (chatRoom.company_ids as string[]) ?? []
  if (!companyIds.includes(user.company_id)) {
    return NextResponse.json({ error: 'この操作はできません' }, { status: 403 })
  }

  const { data: existingPending } = await supabase
    .from('chat_room_closure_requests')
    .select('id')
    .eq('chat_room_id', chatRoomId)
    .eq('status', 'pending')
    .maybeSingle()

  if (existingPending) {
    return NextResponse.json(
      { error: 'すでに終了申請が送信されています。相手の対応をお待ちください。' },
      { status: 409 }
    )
  }

  const { error: insertError } = await supabase.from('chat_room_closure_requests').insert({
    chat_room_id: chatRoomId,
    requester_user_id: user.user_id,
    requester_company_id: user.company_id,
    status: 'pending',
  })

  if (insertError) {
    console.error('chat_room_closure_requests insert failed:', insertError)
    return NextResponse.json({ error: '終了申請の送信に失敗しました' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
