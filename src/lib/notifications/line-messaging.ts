import { messagingApi } from '@line/bot-sdk'
import {
  fetchLineAuthProviderUserId,
  hasLineAuthProviderMirrorDrift,
} from '@/lib/auth/line'
import { createAdminClient } from '@/lib/supabase/admin'
import { generateLineMessage, type LineNotificationData } from './line-templates'
import type { NotificationType } from '@/types/domain'

let clientInstance: messagingApi.MessagingApiClient | null = null
let clientInitAttempted = false

function getClient(): messagingApi.MessagingApiClient | null {
  if (!clientInitAttempted) {
    clientInitAttempted = true
    const token = process.env.LINE_MESSAGING_CHANNEL_ACCESS_TOKEN
    if (!token) {
      console.warn(
        'LINE_MESSAGING_CHANNEL_ACCESS_TOKEN is not set — LINE notifications disabled',
      )
      return null
    }
    clientInstance = new messagingApi.MessagingApiClient({
      channelAccessToken: token,
    })
  }
  return clientInstance
}

async function pushWithRetry(
  lineUserId: string,
  message: string,
  maxRetries: number = 3,
): Promise<void> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const client = getClient()
      if (!client) return
      await client.pushMessage({
        to: lineUserId,
        messages: [{ type: 'text', text: message }],
      })
      return
    } catch (e: unknown) {
      const err = e as { statusCode?: number; status?: number; headers?: Record<string, string>; message?: string }
      const status = err.statusCode ?? err.status

      if (status === 429) {
        if (attempt < maxRetries) {
          const retryAfter = parseInt(err.headers?.['retry-after'] ?? '5', 10)
          await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000))
          continue
        }
        console.warn('LINE push rate limited after retries:', { attempt })
        return
      }

      if (status && status >= 400 && status < 500) {
        console.warn('LINE push failed (client error):', {
          status,
          errorMessage: err.message,
        })
        return
      }

      if (attempt < maxRetries) {
        const delay = Math.pow(2, attempt) * 1000
        await new Promise((resolve) => setTimeout(resolve, delay))
        continue
      }
      console.error('LINE push failed after retries:', {
        errorMessage: err.message,
      })
    }
  }
}

/**
 * design.md compliant low-level function: sendLineNotification(lineUserId, message)
 */
export async function pushLineMessage(
  lineUserId: string,
  message: string,
): Promise<void> {
  await pushWithRetry(lineUserId, message)
}

/**
 * High-level function: userId → lineUserId resolution + settings check + template generation
 */
export async function sendLineNotification(
  userId: string,
  type: NotificationType,
  data: LineNotificationData,
): Promise<void> {
  if (!getClient()) return

  const admin = createAdminClient()
  const { data: user, error } = await admin
    .from('users')
    .select('line_user_id, line_notification_enabled')
    .eq('id', userId)
    .single()

  if (error || !user) {
    console.error('Failed to fetch user for LINE notification:', {
      userId,
      error,
    })
    return
  }

  try {
    const providerLineUserId = await fetchLineAuthProviderUserId(admin, userId)
    if (
      hasLineAuthProviderMirrorDrift({
        userLineUserId: user.line_user_id,
        providerLineUserId,
      })
    ) {
      console.error('LINE notification mirror mismatch detected:', {
        userId,
        userLineUserId: user.line_user_id,
        providerLineUserId,
      })
    }
  } catch (providerError) {
    console.error('Failed to verify LINE notification mirror:', {
      userId,
      error: providerError,
    })
  }

  if (!user.line_user_id) {
    console.warn('User has no line_user_id, skipping LINE notification:', {
      userId,
    })
    return
  }

  if (!user.line_notification_enabled) return

  const message = generateLineMessage(type, data)
  await pushWithRetry(user.line_user_id, message)
}

/**
 * Send LINE notifications to all users in a company
 */
export async function sendLineNotificationsForCompany(
  companyId: string,
  type: NotificationType,
  data: LineNotificationData,
): Promise<void> {
  if (!getClient()) return

  const admin = createAdminClient()
  const { data: users, error } = await admin
    .from('users')
    .select('id')
    .eq('company_id', companyId)

  if (error) {
    console.error('Failed to fetch company users for LINE notification:', { companyId, error })
    return
  }

  if (!users || users.length === 0) return

  await Promise.allSettled(
    users.map((u) => sendLineNotification(u.id, type, data)),
  )
}

// Reset client for testing
export function _resetClient(): void {
  clientInstance = null
  clientInitAttempted = false
}
