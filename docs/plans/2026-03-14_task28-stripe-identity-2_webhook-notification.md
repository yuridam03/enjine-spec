# Task 28-2: Webhook 受信 + 通知連携

**親 Plan:** [docs/plans/2026-03-14_task28-stripe-identity.md](./2026-03-14_task28-stripe-identity.md)
**日付:** 2026-03-14
**タグ:** stripe, webhook, notification, line
**ステータス:** 未着手

---

## 背景 / 目的

Stripe Identity の検証結果を Webhook で受信し、DB のステータスを更新する。検証完了・失敗時に LINE 通知 + in-app 通知を送信する。

## 前提条件・依存

- **Sub 1 完了**: Stripe SDK, クライアント, Middleware 更新済み
- 環境変数 `STRIPE_WEBHOOK_SECRET` が `.env.local` に設定されていること
- 通知システム（`createNotificationsForCompany`, `sendLineNotification`）が実装済み

## 実装ステップ

### Step 1: NotificationType 追加 ★コミットポイント

**1-1. `src/types/domain.ts`**

`NotificationType` に2つのリテラルを追加:

```typescript
export type NotificationType =
  | 'new_application'
  | 'match_established'
  | 'new_message'
  | 'company_approved'
  | 'company_rejected'
  | 'project_approved'
  | 'project_rejected'
  | 'job_posting_approved'
  | 'job_posting_rejected'
  | 'anti_social_expiring'
  | 'phone_reverification_required'
  | 'identity_verified'           // ← 追加
  | 'identity_failed'             // ← 追加
```

**1-2. `src/lib/notifications/templates.ts`**

```typescript
identity_verified: {
  title: '本人確認が完了しました',
  bodyTemplate: '本人確認（Stripe Identity）が承認されました。認証済みバッジがプロフィールに表示されます',
},
identity_failed: {
  title: '本人確認に失敗しました',
  bodyTemplate: '本人確認の審査が通りませんでした。再度お試しいただけます',
},
```

**1-3. `src/lib/notifications/line-templates.ts`**

```typescript
identity_verified: () =>
  '【本人確認完了】本人確認が承認されました。認証済みバッジがプロフィールに表示されます。',
identity_failed: () =>
  '【本人確認失敗】本人確認の審査が通りませんでした。再度お試しいただけます。',
```

**1-4. `src/lib/notifications/helpers.ts`**

`getNotificationLink()` に追加:

```typescript
case 'identity_verified':
case 'identity_failed':
  return '/company'
```

**コミット**: `feat(task28): add identity verification notification types and templates`

### Step 2: Webhook ハンドラ ★コミットポイント

`src/app/api/webhooks/stripe/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getStripeClient } from '@/lib/stripe/client'
import { createAdminClient } from '@/lib/supabase/admin'
import { createNotificationsForCompany } from '@/lib/notifications/service'
import { sendLineNotificationsForCompany } from '@/lib/notifications/line-messaging'
import type Stripe from 'stripe'

// Stripe SDK は Node.js 専用
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const stripe = getStripeClient()

  // 1. 署名検証
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 })
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  if (!webhookSecret) {
    console.error('STRIPE_WEBHOOK_SECRET is not configured')
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 })
  }

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch (err) {
    console.error('Webhook signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  // 2. イベントルーティング
  switch (event.type) {
    case 'identity.verification_session.verified':
      await handleVerified(event.data.object as Stripe.Identity.VerificationSession)
      break
    case 'identity.verification_session.requires_input':
      await handleFailed(event.data.object as Stripe.Identity.VerificationSession, 'identity_failed')
      break
    case 'identity.verification_session.canceled':
    case 'identity.verification_session.expired':
      await handleFailed(event.data.object as Stripe.Identity.VerificationSession, 'identity_failed')
      break
    default:
      // 他の Identity イベント（created, processing）は無視
      break
  }

  // 3. Stripe に 200 返却（受信確認）
  return NextResponse.json({ received: true })
}

async function handleVerified(session: Stripe.Identity.VerificationSession) {
  const companyId = session.metadata?.companyId
  if (!companyId) {
    console.error('Webhook: companyId not found in session metadata', { sessionId: session.id })
    return
  }

  const supabase = createAdminClient()

  // 冪等性チェック: session_id が一致し、status が pending であることを確認
  const { data: company } = await supabase
    .from('companies')
    .select('id, identity_verification_status, stripe_identity_session_id')
    .eq('id', companyId)
    .single()

  if (!company) {
    console.error('Webhook: company not found', { companyId })
    return
  }

  if (company.stripe_identity_session_id !== session.id) {
    console.warn('Webhook: session_id mismatch', {
      companyId,
      expected: company.stripe_identity_session_id,
      received: session.id,
    })
    return
  }

  if (company.identity_verification_status === 'verified') {
    // 既に verified — 冪等（再処理不要）
    return
  }

  // DB 更新
  const { error } = await supabase
    .from('companies')
    .update({ identity_verification_status: 'verified' })
    .eq('id', companyId)

  if (error) {
    console.error('Webhook: failed to update verification status', { companyId, error })
    return
  }

  // 通知送信
  await createNotificationsForCompany({
    companyId,
    type: 'identity_verified',
    title: '本人確認が完了しました',
    body: '本人確認（Stripe Identity）が承認されました。認証済みバッジがプロフィールに表示されます',
    referenceId: companyId,
  })

  await sendLineNotificationsForCompany(companyId, 'identity_verified', {})
}

/**
 * 共通の失敗ハンドラ（requires_input, canceled, expired で使用）
 * ステータス遷移ガード: verified 済みの場合は downgrade しない
 */
async function handleFailed(
  session: Stripe.Identity.VerificationSession,
  notificationType: 'identity_failed',
) {
  const companyId = session.metadata?.companyId
  if (!companyId) {
    console.error('Webhook: companyId not found in session metadata', { sessionId: session.id })
    return
  }

  const supabase = createAdminClient()

  // 冪等性チェック
  const { data: company } = await supabase
    .from('companies')
    .select('id, identity_verification_status, stripe_identity_session_id')
    .eq('id', companyId)
    .single()

  if (!company) {
    console.error('Webhook: company not found', { companyId })
    return
  }

  if (company.stripe_identity_session_id !== session.id) {
    console.warn('Webhook: session_id mismatch', {
      companyId,
      expected: company.stripe_identity_session_id,
      received: session.id,
    })
    return
  }

  // ステータス遷移ガード: verified は downgrade しない
  if (company.identity_verification_status === 'verified') {
    console.warn('Webhook: ignoring failed event for already verified company', { companyId })
    return
  }

  if (company.identity_verification_status === 'failed') {
    // 既に failed — 冪等
    return
  }

  // DB 更新
  const { error } = await supabase
    .from('companies')
    .update({ identity_verification_status: 'failed' })
    .eq('id', companyId)

  if (error) {
    console.error('Webhook: failed to update verification status', { companyId, error })
    return
  }

  // 通知送信
  await createNotificationsForCompany({
    companyId,
    type: notificationType,
    title: '本人確認に失敗しました',
    body: '本人確認の審査が通りませんでした。再度お試しいただけます',
    referenceId: companyId,
  })

  await sendLineNotificationsForCompany(companyId, notificationType, {})
}
```

**LINE 通知の送信先について:**

現在 `sendLineNotification()` は単一ユーザー向け。企業の全メンバーに送るには `sendLineNotificationsForCompany()` ヘルパーが必要。既存の `line-messaging.ts` を確認し、なければ以下のパターンで追加:

```typescript
export async function sendLineNotificationsForCompany(
  companyId: string,
  type: NotificationType,
  data: LineNotificationData,
): Promise<void> {
  const supabase = createAdminClient()
  const { data: users } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', companyId)

  if (!users) return

  await Promise.allSettled(
    users.map(u => sendLineNotification(u.id, type, data))
  )
}
```

**コミット**: `feat(task28): implement stripe webhook handler with identity verification`

### Step 3: セルフレビュー + 検証

```bash
npm run type-check
npm run lint
npm test
```

- Webhook 署名検証の正確性を確認
- 通知テンプレートが `NotificationType` のすべての値を網羅しているか確認（Record 型で強制）
- `line-messaging.ts` の `sendLineNotificationsForCompany` が重複しないか確認

**コミット（必要な場合のみ）**: `fix(task28): address review findings for webhook`

---

## テスト計画（このサブタスク範囲）

### ユニットテスト

| テスト | 検証内容 |
|--------|---------|
| Webhook: 署名なし | 400 返却 |
| Webhook: 署名不正 | 400 返却 |
| Webhook: verified イベント → DB 更新 | `identity_verification_status` = 'verified' |
| Webhook: requires_input イベント → DB 更新 | `identity_verification_status` = 'failed' |
| Webhook: canceled イベント → DB 更新 | `identity_verification_status` = 'failed' |
| Webhook: expired イベント → DB 更新 | `identity_verification_status` = 'failed' |
| Webhook: 冪等性（already verified） | 二重更新なし |
| Webhook: ステータス遷移ガード（verified → failed 防止） | verified 済みなら failed イベントを無視 |
| Webhook: session_id 不一致 | 更新スキップ |
| Webhook: 未知のイベント | 200 返却（無視） |
| 通知テンプレート | identity_verified, identity_failed が Record に存在 |

---

## 変更ファイル一覧

| ファイル | 操作 |
|---------|------|
| `src/types/domain.ts` | 変更（NotificationType 追加） |
| `src/lib/notifications/templates.ts` | 変更（テンプレート追加） |
| `src/lib/notifications/line-templates.ts` | 変更（テンプレート追加） |
| `src/lib/notifications/helpers.ts` | 変更（リンク追加） |
| `src/lib/notifications/line-messaging.ts` | 変更（企業向け一括送信ヘルパー追加） |
| `src/app/api/webhooks/stripe/route.ts` | 新規 |
