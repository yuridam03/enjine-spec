import { sendLineNotification } from '@/lib/notifications/line-messaging'
import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import type { NotificationType } from '@/types/domain'

interface PurchaseOrderNotificationTarget {
  id: string
  ordering_company_id: string
  receiving_company_id: string
  title: string
}

export async function notifyPurchaseOrderStatusChange(params: {
  purchaseOrder: PurchaseOrderNotificationTarget
  type: Extract<
    NotificationType,
    | 'purchase_order_sent'
    | 'purchase_order_approved'
    | 'purchase_order_rejected'
    | 'purchase_order_cancelled'
    | 'purchase_order_completed'
  >
  recipientCompanyId: string
  actorCompanyName?: string
  reason?: string | null
}): Promise<void> {
  const supabase = createAdminClient()
  const { title, body, lineData } = buildNotificationContent(params)

  const { data: users, error: usersError } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', params.recipientCompanyId)

  if (usersError || !users || users.length === 0) {
    console.error('Failed to fetch purchase order notification users:', usersError, {
      companyId: params.recipientCompanyId,
      type: params.type,
    })
    return
  }

  const rows = users.map((user) => ({
    id: generatePrefixedId(ID_PREFIXES.notification),
    user_id: user.id,
    type: params.type,
    title,
    body,
    reference_id: params.purchaseOrder.id,
    is_read: false,
  }))

  const { error: insertError } = await supabase
    .from('notifications')
    .insert(rows)

  if (insertError) {
    console.error('Failed to create purchase order notifications:', insertError, {
      companyId: params.recipientCompanyId,
      type: params.type,
    })
  }

  await Promise.allSettled(
    users.map(async (user) => {
      try {
        await sendLineNotification(user.id, params.type, lineData)
      } catch (error) {
        console.error('Failed to send purchase order LINE notification:', error, {
          userId: user.id,
          type: params.type,
        })
      }
    })
  )
}

function buildNotificationContent(params: {
  purchaseOrder: PurchaseOrderNotificationTarget
  type: NotificationType
  actorCompanyName?: string
  reason?: string | null
}) {
  switch (params.type) {
    case 'purchase_order_sent':
      return {
        title: '発注書が送付されました',
        body: `${params.actorCompanyName ?? '取引先'}から発注書が届きました: ${params.purchaseOrder.title}`,
        lineData: {
          projectTitle: params.purchaseOrder.title,
          applicantCompanyName: params.actorCompanyName,
        },
      }
    case 'purchase_order_approved':
      return {
        title: '発注書が承認されました',
        body: `発注書が承認されました: ${params.purchaseOrder.title}`,
        lineData: {
          projectTitle: params.purchaseOrder.title,
        },
      }
    case 'purchase_order_rejected':
      return {
        title: '発注書が差し戻されました',
        body: `発注書が差し戻されました: ${params.purchaseOrder.title}（理由: ${params.reason ?? ''}）`,
        lineData: {
          projectTitle: params.purchaseOrder.title,
          reason: params.reason ?? undefined,
        },
      }
    case 'purchase_order_cancelled':
      return {
        title: '発注書が取り消されました',
        body: `発注書が取り消されました: ${params.purchaseOrder.title}`,
        lineData: {
          projectTitle: params.purchaseOrder.title,
        },
      }
    case 'purchase_order_completed':
      return {
        title: '発注書が完了しました',
        body: `発注書が完了しました: ${params.purchaseOrder.title}`,
        lineData: {
          projectTitle: params.purchaseOrder.title,
        },
      }
    default:
      return {
        title: '通知',
        body: params.purchaseOrder.title,
        lineData: {
          projectTitle: params.purchaseOrder.title,
        },
      }
  }
}
