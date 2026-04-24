# Task 28-1: Stripe 基盤 + セッション作成 API

**親 Plan:** [docs/plans/2026-03-14_task28-stripe-identity.md](./2026-03-14_task28-stripe-identity.md)
**日付:** 2026-03-14
**タグ:** stripe, identity, api, foundation
**ステータス:** 未着手

---

## 背景 / 目的

Stripe Identity 統合の基盤を構築する。Stripe SDK の導入、クライアント初期化、Middleware の Webhook 除外設定、セッション作成 API の実装を行う。

## 前提条件・依存

- `companies.identity_verification_status` カラム済み（DEFAULT 'none'）
- `companies.stripe_identity_session_id` カラム済み（nullable）
- `VerificationStatus` 型定義済み
- 環境変数 `STRIPE_SECRET_KEY` が `.env.local` に設定されていること

## 実装ステップ

### Step 1: Stripe SDK 導入 + クライアント作成 ★コミットポイント

**1-1. パッケージインストール**

```bash
npm install stripe
```

**1-2. Stripe クライアント作成**

`src/lib/stripe/client.ts`:

```typescript
import Stripe from 'stripe'

let stripeInstance: Stripe | null = null

export function getStripeClient(): Stripe {
  if (!stripeInstance) {
    const secretKey = process.env.STRIPE_SECRET_KEY
    if (!secretKey) {
      throw new Error('STRIPE_SECRET_KEY is not configured')
    }
    stripeInstance = new Stripe(secretKey, {
      apiVersion: '2025-04-30.basil',
      maxNetworkRetries: 3,
    })
  }
  return stripeInstance
}
```

- lazy initialization（テスト時にキー未設定でもインポートエラーにならない）
- `maxNetworkRetries: 3` は `engine/` の既存設定に合わせる
- `apiVersion` は Stripe SDK バンドル版を使用（npm パッケージに含まれる最新安定版）

**コミット**: `feat(task28): add stripe sdk and client initialization`

### Step 2: Middleware 更新（Webhook 認証除外） ★コミットポイント

`src/middleware.ts` の `isPublicRoute()` を修正:

```typescript
function isPublicRoute(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/webhooks/') ||    // ← 追加
    pathname.startsWith('/_next/') ||
    pathname === '/favicon.ico'
  )
}
```

**理由**: Webhook は Stripe 署名で保護されるため、JWT 認証は不要かつ不可能（Stripe サーバーからのリクエストに JWT はない）。

**コミット**: `feat(task28): exclude webhook routes from jwt auth`

### Step 3: セッション作成 API ★コミットポイント

`src/app/api/identity/create-session/route.ts`:

```typescript
import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripeClient } from '@/lib/stripe/client'

export async function POST() {
  // 1. 認証
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  // 2. 認可: admin ロールのみ
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Only company admin can perform identity verification' },
      { status: 403 }
    )
  }

  // 3. 企業ステータス確認
  const supabase = createAdminClient()
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, name, status, identity_verification_status')
    .eq('id', user.company_id)
    .single()

  if (companyError || !company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  if (company.status !== 'active') {
    return NextResponse.json(
      { error: 'Active company required for identity verification' },
      { status: 403 }
    )
  }

  // 4. 二重実行防止
  if (company.identity_verification_status === 'pending') {
    return NextResponse.json(
      { error: 'Identity verification is already in progress' },
      { status: 409 }
    )
  }

  // 5. verified の場合も再実行を防止
  if (company.identity_verification_status === 'verified') {
    return NextResponse.json(
      { error: 'Identity verification is already completed' },
      { status: 409 }
    )
  }

  // 6. Stripe Identity セッション作成
  try {
    const stripe = getStripeClient()

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    const session = await stripe.identity.verificationSessions.create({
      type: 'document',
      options: {
        document: {
          allowed_types: ['passport', 'id_card', 'driving_license'],
        },
      },
      metadata: {
        companyId: company.id,
        userId: user.user_id,
      },
      return_url: `${baseUrl}/company`,
    })

    // 7. DB 更新: status → pending, session_id 保存
    const { error: updateError } = await supabase
      .from('companies')
      .update({
        identity_verification_status: 'pending',
        stripe_identity_session_id: session.id,
      })
      .eq('id', company.id)

    if (updateError) {
      console.error('Failed to update company verification status:', updateError)
      return NextResponse.json(
        { error: 'Failed to initiate verification' },
        { status: 500 }
      )
    }

    // 8. レスポンス: Stripe hosted UI の URL
    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
    })
  } catch (error) {
    console.error('Stripe Identity session creation failed:', error)
    return NextResponse.json(
      { error: 'Failed to create verification session' },
      { status: 500 }
    )
  }
}
```

**認可チェック順序:**
1. JWT 認証（getCurrentUser）
2. phone_verified チェック
3. company_id 存在チェック
4. admin ロールチェック
5. 企業 active ステータスチェック
6. 二重実行防止（pending / verified チェック）

**コミット**: `feat(task28): implement identity verification session creation api`

### Step 4: セルフレビュー + 検証

```bash
npm run type-check
npm run lint
npm test
```

- diff 通読: 不要なデバッグコード、ハードコード値の確認
- Middleware 変更が既存ルートに影響しないことを確認

**コミット（必要な場合のみ）**: `fix(task28): address review findings for foundation`

---

## テスト計画（このサブタスク範囲）

### ユニットテスト

- `getStripeClient()`: キー設定時にインスタンス返却
- `getStripeClient()`: キー未設定時にエラー

### API テスト（統合）

| テスト | 期待結果 |
|--------|---------|
| POST /api/identity/create-session: 未認証 | 401 |
| POST /api/identity/create-session: member ロール | 403 |
| POST /api/identity/create-session: provisional 企業 | 403 |
| POST /api/identity/create-session: already pending | 409 |
| POST /api/identity/create-session: already verified | 409 |
| POST /api/identity/create-session: 正常系（admin + active） | 200 + url |

---

## 変更ファイル一覧

| ファイル | 操作 |
|---------|------|
| `package.json` | 変更（stripe 追加） |
| `src/lib/stripe/client.ts` | 新規 |
| `src/middleware.ts` | 変更（1行追加） |
| `src/app/api/identity/create-session/route.ts` | 新規 |
