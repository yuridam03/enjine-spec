import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import type { NotificationType } from '@/types/domain'

/**
 * Create notifications for all active admin users.
 * Fire-and-forget: logs errors but does not throw.
 */
export async function createNotificationsForAdmins(params: {
  type: NotificationType
  title: string
  body: string
  referenceId?: string
}): Promise<void> {
  const supabase = createAdminClient()

  const { data: admins, error: adminsError } = await supabase
    .from('admin_users')
    .select('id')
    .eq('is_active', true)

  if (adminsError || !admins || admins.length === 0) {
    console.error('Failed to fetch admin users for notification:', adminsError)
    return
  }

  // Admin notifications go to the notifications table with admin user IDs
  const rows = admins.map(admin => ({
    id: generatePrefixedId(ID_PREFIXES.notification),
    user_id: admin.id,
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
    console.error('Failed to create admin notifications:', error, { type: params.type })
  }
}
