import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import type { Database } from '@/types/database'

type PurchaseOrderRow = Database['public']['Tables']['purchase_orders']['Row']
type ChatRoomRow = Pick<
  Database['public']['Tables']['chat_rooms']['Row'],
  'id' | 'company_ids'
>

export type PurchaseOrderChatEventType = 'sent' | 'approved' | 'rejected' | 'cancelled'

function buildPurchaseOrderDownloadPath(purchaseOrderId: string) {
  return `/purchase-orders/${purchaseOrderId}/download`
}

function truncateReason(reason: string, maxLength: number = 120) {
  const chars = [...reason.trim()]
  if (chars.length <= maxLength) {
    return chars.join('')
  }

  return `${chars.slice(0, maxLength).join('')}…`
}

function buildSystemMessageContent(params: {
  orderNumber: string
  eventType: PurchaseOrderChatEventType
  rejectionReason?: string | null
}) {
  const prefix = `発注書 ${params.orderNumber}`

  switch (params.eventType) {
    case 'sent':
      return `${prefix} が送信されました`
    case 'approved':
      return `${prefix} が承認されました`
    case 'rejected': {
      const reason = params.rejectionReason ? truncateReason(params.rejectionReason) : null
      return reason
        ? `${prefix} が差し戻されました（理由: ${reason}）`
        : `${prefix} が差し戻されました`
    }
    case 'cancelled':
      return `${prefix} が取消されました`
  }
}

function findChatRoomForPurchaseOrder(
  chatRooms: ChatRoomRow[],
  purchaseOrder: Pick<PurchaseOrderRow, 'ordering_company_id' | 'receiving_company_id'>
) {
  return chatRooms.find((chatRoom) => {
    const companyIds = chatRoom.company_ids ?? []
    return (
      companyIds.includes(purchaseOrder.ordering_company_id) &&
      companyIds.includes(purchaseOrder.receiving_company_id)
    )
  })
}

export async function postPurchaseOrderSystemMessage(params: {
  purchaseOrder: PurchaseOrderRow
  actorUserId: string
  eventType: PurchaseOrderChatEventType
  rejectionReason?: string | null
}) {
  const supabase = createAdminClient()
  const { purchaseOrder } = params

  const { data: chatRooms, error: chatRoomError } = await supabase
    .from('chat_rooms')
    .select('id, company_ids')
    .eq('project_id', purchaseOrder.project_id)

  if (chatRoomError) {
    throw new Error(`Failed to fetch chat room: ${chatRoomError.message}`)
  }

  const chatRoom = findChatRoomForPurchaseOrder(chatRooms ?? [], purchaseOrder)
  if (!chatRoom) {
    return { posted: false as const, reason: 'chat_room_not_found' as const }
  }

  const content = buildSystemMessageContent({
    orderNumber: purchaseOrder.order_number,
    eventType: params.eventType,
    rejectionReason: params.rejectionReason,
  })

  const { error: insertError } = await supabase.from('messages').insert({
    id: generatePrefixedId(ID_PREFIXES.message),
    chat_room_id: chatRoom.id,
    sender_user_id: params.actorUserId,
    message_kind: 'system',
    content,
    attachment_urls: purchaseOrder.pdf_url ? [buildPurchaseOrderDownloadPath(purchaseOrder.id)] : [],
    read_by_user_ids: [params.actorUserId],
  })

  if (insertError) {
    throw new Error(`Failed to insert system message: ${insertError.message}`)
  }

  return { posted: true as const, chatRoomId: chatRoom.id, content }
}
