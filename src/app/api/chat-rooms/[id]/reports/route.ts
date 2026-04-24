import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId, ID_PREFIXES } from '@/lib/id'

const reportBodySchema = z.object({
  category: z.enum(['harassment', 'inappropriate', 'other']),
  detail: z.string().max(8000).optional().default(''),
})

function pickReportedCompanyId(companyIds: string[], reporterCompanyId: string): string | null {
  const others = companyIds.filter((id) => id !== reporterCompanyId)
  return others[0] ?? null
}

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

  const parsed = reportBodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: '入力内容を確認してください' }, { status: 400 })
  }

  const supabase = createAdminClient()

  const { data: chatRoom } = await supabase
    .from('chat_rooms')
    .select('participant_user_ids, company_ids')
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

  const reportedCompanyId = pickReportedCompanyId(companyIds, user.company_id)
  if (!reportedCompanyId) {
    return NextResponse.json({ error: '通報先の会社を特定できません' }, { status: 400 })
  }

  const { error: insertError } = await supabase.from('chat_room_reports').insert({
    chat_room_id: chatRoomId,
    reporter_user_id: user.user_id,
    reporter_company_id: user.company_id,
    reported_company_id: reportedCompanyId,
    category: parsed.data.category,
    detail: parsed.data.detail.trim(),
  })

  if (insertError) {
    console.error('chat_room_reports insert failed:', insertError)
    return NextResponse.json({ error: '通報の送信に失敗しました' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
