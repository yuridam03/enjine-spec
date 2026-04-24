/**
 * Billing hook points — called when badge status changes.
 *
 * Requirement: "1件確認済みで課金スタート"
 * → First badge approved triggers billing start.
 *
 * Current implementation: stub (log only).
 * Replace with Stripe integration in the billing task.
 */

import type { BadgeType } from '@/types/domain'

export interface BillingHookContext {
  companyId: string
  badgeType: BadgeType
  isFirstBadge: boolean
  totalVerifiedCount: number
}

export async function onBadgeApproved(context: BillingHookContext): Promise<void> {
  if (context.isFirstBadge) {
    console.log(
      `[billing-hook] First badge approved for company ${context.companyId}. ` +
      `Badge type: ${context.badgeType}. Billing start trigger point.`
    )
    // TODO: 課金タスクで以下を実装
    // 1. Stripe Subscription 作成
    // 2. 無料期間の開始（初月無料の場合）
    // 3. 課金開始通知
  }
}

export async function onAllBadgesExpired(companyId: string): Promise<void> {
  console.log(
    `[billing-hook] All badges expired for company ${companyId}. ` +
    `Subscription cancellation trigger point.`
  )
  // TODO: 課金タスクで以下を実装
  // 1. Stripe Subscription の一時停止 or キャンセル検討
  // 2. フィルター除外の最終確認
}
