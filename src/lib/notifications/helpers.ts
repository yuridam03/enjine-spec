import type { NotificationType } from '@/types/domain'

export interface NotificationResponse {
  id: string
  userId: string
  type: NotificationType
  title: string
  body: string
  referenceId: string | null
  isRead: boolean
  createdAt: string
}

export interface NotificationRow {
  id: string
  user_id: string
  type: string
  title: string
  body: string
  reference_id: string | null
  is_read: boolean
  created_at: string
}

export function notificationRowToResponse(row: NotificationRow): NotificationResponse {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type as NotificationType,
    title: row.title,
    body: row.body,
    referenceId: row.reference_id,
    isRead: row.is_read,
    createdAt: row.created_at,
  }
}

export function getNotificationLink(type: NotificationType, referenceId: string | null): string {
  switch (type) {
    case 'new_application':
      return referenceId ? `/projects/${referenceId}/applications` : '/projects'
    case 'match_established':
      return '/messages'
    case 'new_message':
      return referenceId ? `/messages/${referenceId}` : '/messages'
    case 'company_approved':
    case 'company_rejected':
    case 'anti_social_expiring':
    case 'identity_verified':
    case 'identity_failed':
      return '/company'
    case 'project_approved':
    case 'project_rejected':
      return referenceId ? `/projects/${referenceId}` : '/projects'
    case 'job_posting_approved':
    case 'job_posting_rejected':
      return referenceId ? `/job-postings/${referenceId}` : '/job-postings'
    case 'phone_reverification_required':
      return '/auth/register'
    case 'review_received':
      return '/company'
    case 'badge_application_submitted':
      return '/admin/badge-applications'
    case 'badge_application_approved':
    case 'badge_application_rejected':
    case 'badge_expiring':
      return '/company/badges'
    case 'purchase_order_sent':
    case 'purchase_order_approved':
    case 'purchase_order_rejected':
    case 'purchase_order_cancelled':
    case 'purchase_order_completed':
      return referenceId ? `/purchase-orders/${referenceId}` : '/purchase-orders'
    default:
      return '/notifications'
  }
}

export function formatRelativeTime(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffSeconds = Math.floor(diffMs / 1000)
  const diffMinutes = Math.floor(diffSeconds / 60)
  const diffHours = Math.floor(diffMinutes / 60)
  const diffDays = Math.floor(diffHours / 24)
  const diffWeeks = Math.floor(diffDays / 7)
  const diffMonths = Math.floor(diffDays / 30)

  if (diffMinutes < 1) return 'たった今'
  if (diffHours < 1) return `${diffMinutes}分前`
  if (diffDays < 1) return `${diffHours}時間前`
  if (diffWeeks < 1) return `${diffDays}日前`
  if (diffMonths < 1) return `${diffWeeks}週間前`
  return `${diffMonths}ヶ月前`
}
