import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId, ID_PREFIXES } from '@/lib/id'

const respondBodySchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(['approve', 'reject']),
})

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

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const parsed = respondBodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: '入力内容を確認してください' }, { status: 400 })
  }

  const { requestId, decision } = parsed.data
  if (!isValidPrefixedId(requestId, ID_PREFIXES.chatRoomClosureRequest)) {
    return NextResponse.json({ error: 'Invalid request ID' }, { status: 400 })
  }

  const supabase = createAdminClient()

  const { data: closureReq } = await supabase
    .from('chat_room_closure_requests')
    .select('id, chat_room_id, requester_company_id, status')
    .eq('id', requestId)
    .single()

  if (!closureReq || closureReq.chat_room_id !== chatRoomId) {
    return NextResponse.json({ error: '終了申請が見つかりません' }, { status: 404 })
  }
  if (closureReq.status !== 'pending') {
    return NextResponse.json({ error: 'この終了申請はすでに処理されています' }, { status: 400 })
  }

  if (closureReq.requester_company_id === user.company_id) {
    return NextResponse.json({ error: '自分の会社が送った申請は承認・拒否できません' }, { status: 403 })
  }

  const { data: chatRoom } = await supabase
    .from('chat_rooms')
    .select('participant_user_ids, company_ids, messaging_closed_at')
    .eq('id', chatRoomId)
    .single()

  if (!chatRoom) return NextResponse.json({ error: 'チャットルームが見つかりません' }, { status: 404 })
  if (!(chatRoom.participant_user_ids ?? []).includes(user.user_id)) {
    return NextResponse.json({ error: 'このチャットルームに参加していません' }, { status: 403 })
  }

  const companyIds = (chatRoom.company_ids as string[]) ?? []
  if (!companyIds.includes(user.company_id)) {
    return NextResponse.json({ error: 'この操作はできません' }, { status: 403 })
  }

  const resolvedAt = new Date().toISOString()

  if (decision === 'reject') {
    const { error: updErr } = await supabase
      .from('chat_room_closure_requests')
      .update({ status: 'rejected', resolved_at: resolvedAt })
      .eq('id', requestId)
      .eq('status', 'pending')

    if (updErr) {
      console.error('closure reject failed:', updErr)
      return NextResponse.json({ error: '処理に失敗しました' }, { status: 500 })
    }
    return NextResponse.json({ ok: true, status: 'rejected' })
  }

  // approve
  if (chatRoom.messaging_closed_at) {
    return NextResponse.json({ error: 'このトークルームはすでに終了しています' }, { status: 400 })
  }

  const { error: roomErr } = await supabase
    .from('chat_rooms')
    .update({ messaging_closed_at: resolvedAt })
    .eq('id', chatRoomId)
    .is('messaging_closed_at', null)

  if (roomErr) {
    console.error('closure approve room update failed:', roomErr)
    return NextResponse.json({ error: 'トークルームの終了処理に失敗しました' }, { status: 500 })
  }

  const { error: reqErr } = await supabase
    .from('chat_room_closure_requests')
    .update({ status: 'approved', resolved_at: resolvedAt })
    .eq('id', requestId)
    .eq('status', 'pending')

  if (reqErr) {
    console.error('closure approve request update failed:', reqErr)
    return NextResponse.json({ error: '終了申請の更新に失敗しました' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, status: 'approved' })
}
