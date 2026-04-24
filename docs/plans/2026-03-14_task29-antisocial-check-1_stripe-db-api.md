# Task 29-1: DB・Stripe基盤 + 申し込みAPI

**親Plan**: [task29-antisocial-check.md](./2026-03-14_task29-antisocial-check.md)
**日付**: 2026-03-14
**タグ**: antisocial-check, stripe, database, api

---

## 背景・前提

反社チェック機能の基盤レイヤーを構築する。具体的には:
- 反社チェック申請を記録する `anti_social_checks` テーブルの作成
- Stripe SDK の導入と Checkout Session 作成 API
- Stripe Webhook による決済完了処理
- 関連する型定義・ユーティリティの追加

### 依存
- 既存: `companies` テーブルの `anti_social_check_status` / `anti_social_check_expires_at` カラム
- 既存: `getCurrentUser()` 認証パターン、`createAdminClient()` DB操作パターン
- 既存: `generatePrefixedId()` ID生成パターン

### 後続サブタスクへの影響
- Sub 2（管理画面）: `anti_social_checks` テーブルの読み取り・更新 API
- Sub 3（企業UI・Cron）: 企業側の申し込みボタン、Cron による期限管理

---

## 実装ステップ

### Step 1: `anti_social_checks` テーブルのマイグレーション

**ファイル**: `supabase/migrations/20260314000001_create_anti_social_checks.sql`

```sql
CREATE TABLE anti_social_checks (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('asc')
    CHECK (id ~ '^asc_[A-Za-z0-9]{22}$'),
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  stripe_checkout_session_id TEXT,
  stripe_payment_intent_id TEXT,
  amount INTEGER NOT NULL,  -- JPY (smallest unit = 1 yen)
  status TEXT NOT NULL DEFAULT 'payment_pending'
    CHECK (status IN ('payment_pending', 'paid', 'approved', 'rejected')),
  reviewed_by_admin_id UUID REFERENCES admin_users(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- updated_at トリガー
CREATE TRIGGER set_anti_social_checks_updated_at
  BEFORE UPDATE ON anti_social_checks
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS 有効化（service_role のみアクセス）
ALTER TABLE anti_social_checks ENABLE ROW LEVEL SECURITY;

-- インデックス
CREATE INDEX idx_anti_social_checks_company_id ON anti_social_checks(company_id);
CREATE INDEX idx_anti_social_checks_status ON anti_social_checks(status);
CREATE INDEX idx_anti_social_checks_stripe_session ON anti_social_checks(stripe_checkout_session_id);

-- 同一企業の同時申請防止（payment_pending or paid の申請は1社1件まで）
CREATE UNIQUE INDEX idx_anti_social_checks_active_per_company
  ON anti_social_checks(company_id)
  WHERE status IN ('payment_pending', 'paid');
```

**検証**: `supabase db reset` 成功

**ここでコミット可能**

### Step 2: Stripe SDK セットアップ + 型定義・ID prefix 追加

**新規ファイル**:
- `src/lib/stripe/client.ts`

**修正ファイル**:
- `package.json` (`stripe` 追加)
- `src/lib/id.ts` (`antiSocialCheck: 'asc'` 追加)
- `src/types/domain.ts` (`AntiSocialCheck` interface, `AntiSocialCheckStatus` type 追加)
- `.env.example` (Stripe 環境変数追加)

```typescript
// src/lib/stripe/client.ts
import Stripe from 'stripe'

let stripeInstance: Stripe | null = null

export function getStripe(): Stripe {
  if (!stripeInstance) {
    const key = process.env.STRIPE_SECRET_KEY
    if (!key) throw new Error('STRIPE_SECRET_KEY is not set')
    stripeInstance = new Stripe(key, {
      apiVersion: '2025-01-27.acacia',  // 最新安定版を使用
    })
  }
  return stripeInstance
}
```

```typescript
// src/types/domain.ts に追加
export type AntiSocialCheckStatus =
  | 'payment_pending'
  | 'paid'
  | 'approved'
  | 'rejected'

export interface AntiSocialCheck {
  id: string
  companyId: string
  stripeCheckoutSessionId: string | null
  stripePaymentIntentId: string | null
  amount: number
  status: AntiSocialCheckStatus
  reviewedByAdminId: string | null
  reviewedAt: Date | null
  rejectionReason: string | null
  expiresAt: Date | null
  createdAt: Date
  updatedAt: Date
}
```

```
# .env.example に追加
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_ANTISOCIAL_CHECK_PRICE_ID=price_...
ANTISOCIAL_CHECK_PRICE_JPY=10000
```

**ここでコミット可能**

### Step 3: 申し込み API（Stripe Checkout Session 作成）

**新規ファイル**: `src/app/api/antisocial-check/apply/route.ts`

```typescript
// POST /api/antisocial-check/apply
// 認証: getCurrentUser() + phone_verified + company_id 必須 + role === 'admin'
// バリデーション:
//   - 企業ステータスが 'active' であること
//   - anti_social_check_status が 'none' or 'failed' であること（pending/verified は申し込み不可）
//   - 既に payment_pending の申請が存在しないこと（重複防止）
// 処理:
//   1. anti_social_checks テーブルに status='payment_pending' で INSERT
//   2. Stripe Checkout Session を作成（mode: 'payment', line_items: Price ID 使用）
//      - success_url: /antisocial-check/success?session_id={CHECKOUT_SESSION_ID}
//      - cancel_url: /antisocial-check/cancel
//      - metadata: { anti_social_check_id, company_id }
//      - client_reference_id: company_id
//   3. stripe_checkout_session_id を anti_social_checks に UPDATE
//   4. Checkout Session の URL を返却
// レスポンス: { checkoutUrl: string }
// エラー: 400（バリデーション失敗）, 401, 500
```

**重要な考慮事項**:
- **Price ID 優先**: `STRIPE_ANTISOCIAL_CHECK_PRICE_ID` があれば必ず使用（`line_items: [{ price: priceId, quantity: 1 }]`）
- **フォールバック**: Price ID が未設定の場合のみ `ANTISOCIAL_CHECK_PRICE_JPY` から動的に構築（`line_items: [{ price_data: { currency: 'jpy', unit_amount: priceJpy, product_data: { name: '反社チェック' } }, quantity: 1 }]`）
- 日本円は小数なし（`currency: 'jpy'`, `unit_amount` = そのまま円）

### Step 4: Stripe Webhook ハンドラ

**新規ファイル**: `src/app/api/webhooks/stripe/route.ts`

```typescript
// POST /api/webhooks/stripe
// 認証: Stripe Webhook 署名検証（STRIPE_WEBHOOK_SECRET）
// Next.js の bodyParser を無効化して raw body を取得する必要がある
// 処理するイベント:
//   checkout.session.completed:
//     1. payment_status === 'paid' を確認（未払いは無視）
//     2. metadata.anti_social_check_id を取得（不足時はログ出力 + 200 返却で終了）
//     3. anti_social_check_id で DB 検索。不存在ならログ + 200 返却
//     4. べき等性チェック: status が既に 'paid' 以降なら処理スキップ
//     5. 企業の status が 'active' か確認（停止/退会企業の場合はログ + スキップ）
//     6. anti_social_checks.status を 'paid' に更新
//     7. stripe_payment_intent_id を保存
//     8. companies.anti_social_check_status を 'pending' に更新
//   checkout.session.expired:
//     1. metadata.anti_social_check_id があれば、レコードの status が 'payment_pending' のまま保持
//     2. ログ出力（再申請可能な状態）
//     3. 部分ユニーク制約により、payment_pending レコードが残るため再申請時にはまずこのレコードを削除する
//        → apply API で「既存 payment_pending があれば削除してから新規作成」の処理を追加
// レスポンス: 200（常に成功を返す、リトライ防止）
// エラーは内部ログのみ、Stripe への再送を防ぐため 200 を返す
```

**注意点**:
- Next.js App Router では `export const runtime = 'nodejs'` が必要（Edge Runtime では raw body 取得不可）
- `request.text()` で raw body を取得し、`stripe.webhooks.constructEvent()` で検証
- べき等性: `anti_social_check_id` + 現在の status で既に処理済みかチェック
- metadata 不足・DB 不存在: ログ出力のみで 200 を返す（Stripe の再送を防止）
- 企業ステータス変更対応: 決済完了時に企業が `active` でない場合はログ出力 + 処理スキップ（返金は手動対応）

**ここでコミット可能**

### Step 5: テスト

**新規ファイル**:
- `src/__tests__/unit/antisocial-check/apply.test.ts`
- `src/__tests__/unit/antisocial-check/webhook.test.ts`

| テストケース | 期待結果 |
|------------|---------|
| 未認証で申し込み | 401 |
| phone_verified=false で申し込み | 403 |
| company_id=null で申し込み | 400 |
| role=member で申し込み | 403（admin のみ） |
| 企業 status が provisional で申し込み | 400 |
| anti_social_check_status が pending で申し込み | 400（重複） |
| anti_social_check_status が verified で申し込み | 400（有効期限内） |
| 正常申し込み（none） | 200, checkoutUrl 返却 |
| 正常申し込み（failed から再申し込み） | 200 |
| Webhook: 有効な署名 + checkout.session.completed | 200, status → paid, companies status → pending |
| Webhook: 無効な署名 | 400 |
| Webhook: 不明なイベントタイプ | 200（無視） |
| Webhook: 既に処理済みの session | 200（べき等、再処理なし） |

### Step 6: セルフレビュー（Sub 1）

- [ ] lint / type-check 通過
- [ ] テスト全通過
- [ ] diff 通読
- [ ] Stripe Secret Key がコードにハードコードされていないこと
- [ ] Webhook の署名検証がバイパスされていないこと
- [ ] SQL: テーブル名・カラム名が既存コードと一致すること

**ここでコミット & セッション区切り可**

---

## 環境変数一覧

| 変数名 | 用途 | 例 |
|--------|------|---|
| `STRIPE_SECRET_KEY` | Stripe API シークレットキー | `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | Webhook 署名検証シークレット | `whsec_...` |
| `STRIPE_ANTISOCIAL_CHECK_PRICE_ID` | Stripe Price ID（事前作成） | `price_...` |
| `ANTISOCIAL_CHECK_PRICE_JPY` | 反社チェック料金（フォールバック） | `10000` |
