import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import type { NotificationType } from '@/types/domain'

export async function createNotification(params: {
  userId: string
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void> {
  const supabase = createAdminClient()
  const { error } = await supabase
    .from('notifications')
    .insert({
      id: generatePrefixedId(ID_PREFIXES.notification),
      user_id: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      reference_id: params.referenceId ?? null,
      is_read: false,
    })

  if (error) {
    console.error('Failed to create notification:', error, { userId: params.userId, type: params.type })
  }
}

export async function createNotificationsForCompany(params: {
  companyId: string
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void> {
  const supabase = createAdminClient()

  const { data: users, error: usersError } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', params.companyId)

  if (usersError || !users || users.length === 0) {
    console.error('Failed to fetch company users for notification:', usersError, { companyId: params.companyId })
    return
  }

  const rows = users.map(u => ({
    id: generatePrefixedId(ID_PREFIXES.notification),
    user_id: u.id,
    type: params.type,
    title: params.title,
    body: params.body,
    reference_id: params.referenceId ?? null,
    is_read: false,
  }))

  const { error } = await supabase
    .from('notifications')
    .insert(rows)

  if (error) {
    console.error('Failed to create company notifications:', error, { companyId: params.companyId, type: params.type })
  }
}

export async function createNotificationsForChatParticipants(params: {
  chatRoomId: string
  excludeUserId: string
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void> {
  const supabase = createAdminClient()

  const { data: chatRoom, error: chatError } = await supabase
    .from('chat_rooms')
    .select('participant_user_ids')
    .eq('id', params.chatRoomId)
    .single()

  if (chatError || !chatRoom) {
    console.error('Failed to fetch chat room for notification:', chatError, { chatRoomId: params.chatRoomId })
    return
  }

  const recipientIds = (chatRoom.participant_user_ids as string[])
    .filter(id => id !== params.excludeUserId)

  if (recipientIds.length === 0) return

  const rows = recipientIds.map(userId => ({
    id: generatePrefixedId(ID_PREFIXES.notification),
    user_id: userId,
    type: params.type,
    title: params.title,
    body: params.body,
    reference_id: params.referenceId ?? null,
    is_read: false,
  }))

  const { error } = await supabase
    .from('notifications')
    .insert(rows)

  if (error) {
    console.error('Failed to create chat notifications:', error, { chatRoomId: params.chatRoomId, type: params.type })
  }
}
