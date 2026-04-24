# Task 29: 反社チェック機能実装

**日付**: 2026-03-14
**Requirements**: 14（反社チェック（有料プラン））
**タグ**: antisocial-check, stripe, admin, cron, badge

---

## 背景 / 目的

Requirement 14 では、企業の管理者が反社会的勢力でないことを有料で証明し、取引相手からの信頼を高める機能が定義されている。

主な機能:
1. **申し込み・Stripe決済**: 企業管理者が反社チェックを有料オプションとして申し込み、Stripe で決済
2. **チェック実施**: 運営による手動審査（MVP）。将来的に外部API連携も視野
3. **「NO反社」バッジ**: 認証済み企業のプロフィール・検索結果に表示
4. **有効期限管理**: デフォルト1年、期限前に更新通知
5. **運営管理画面**: 反社チェック申請の一覧・承認・却下

### 既存基盤の活用

以下は既に実装済みであり、本タスクはこれらの上に構築する:
- `companies.anti_social_check_status` / `anti_social_check_expires_at` カラム（マイグレーション済み）
- `VerificationStatus = 'none' | 'pending' | 'verified' | 'failed'`（型定義済み）
- `BadgeDisplay.tsx` の "NO反社" バッジ表示ロジック（`verified` 時に表示）
- `NotificationType` の `'anti_social_expiring'` + LINE テンプレート
- 検索フィルタの `antiSocialCheckStatus` 対応
- 管理ダッシュボード基盤（Task 24）、企業承認フロー（Task 25）

## 非ゴール（今回やらないこと）

- 外部反社チェックAPI との自動連携（MVPは運営手動審査）
- サブスクリプション型課金（単発の Stripe Checkout で決済）
- 反社チェック料金のプラン分け（固定金額）
- 反社チェック結果の PDF 出力・証明書発行
- 反社チェック履歴のユーザー向け一覧表示（管理画面のみ）
- Stripe 返金フロー（手動対応）

## 関連する過去 plan

| Plan | 関連内容 |
|------|---------|
| [task24-admin-dashboard](./2026-03-13_task24-admin-dashboard.md) | 管理者認証基盤（admin_users + AdminJWT）、管理画面レイアウト |
| [task25-company-approval](./2026-03-13_task25-company-approval.md) | 企業承認フロー、Admin API パターン、通知連携 |
| [task23-line-notification](./2026-03-13_task23-line-notification.md) | LINE 通知送信パターン、`sendLineNotification` |
| [task22-in-app-notification](./2026-03-13_task22-in-app-notification.md) | `createNotification` / `createNotificationsForCompany` パターン |
| [task8-company-crud-api](./2026-03-13_task8-company-crud-api.md) | 企業 CRUD パターン、`companyRowToResponse` |

## 前提条件・制約

### DB スキーマ（既存）
- `companies.anti_social_check_status`: `TEXT NOT NULL DEFAULT 'none'`
- `companies.anti_social_check_expires_at`: `TIMESTAMPTZ`（nullable）
- VerificationStatus: `'none' | 'pending' | 'verified' | 'failed'`

### 技術制約
- Stripe SDK: `stripe` パッケージを新規インストール（Next.js サーバーサイド）
- Stripe Checkout: サーバーサイドで Session 作成 → クライアントをリダイレクト
- Stripe Webhook: `POST /api/webhooks/stripe` で `checkout.session.completed` を処理
- Webhook 署名検証: `STRIPE_WEBHOOK_SECRET` で改ざん防止
- 決済と審査は別フロー: 決済完了 → `pending`、管理者承認 → `verified`

### 既存コードベースの制約
- API 認証: `getCurrentUser()` → null チェック → `phone_verified` チェック
- Admin API: `getCurrentAdmin()` で管理者認証
- DB 操作: `createAdminClient()`（service_role）で RLS バイパス
- ID 生成: `generatePrefixedId()` with prefix constant
- Cron 認証: `CRON_SECRET` Bearer トークン

## 設計方針

### 採用案: 新規テーブル `anti_social_checks` + Stripe Checkout + 運営手動審査

**構成:**

```
# 新規テーブル
anti_social_checks
  - id (asc_prefix)
  - company_id (FK → companies)
  - stripe_checkout_session_id
  - stripe_payment_intent_id
  - amount (integer, JPY)
  - status: 'payment_pending' | 'paid' | 'under_review' | 'approved' | 'rejected'
  - reviewed_by_admin_id (FK → admin_users, nullable)
  - reviewed_at (nullable)
  - rejection_reason (nullable)
  - expires_at (nullable, set on approval = NOW() + 1 year)
  - created_at, updated_at

# API Routes
POST /api/antisocial-check/apply          # 申し込み（Checkout Session 作成）
POST /api/webhooks/stripe                 # Webhook（決済完了処理）
GET  /api/admin/antisocial-checks         # 管理者: 申請一覧
POST /api/admin/antisocial-checks/[id]/approve  # 管理者: 承認
POST /api/admin/antisocial-checks/[id]/reject   # 管理者: 却下
POST /api/cron/antisocial-check-expiry    # Cron: 期限通知 + 自動期限切れ

# Pages
/admin/antisocial-checks                  # 管理者: 反社チェック一覧
/antisocial-check/success                 # Stripe 決済成功リダイレクト
/antisocial-check/cancel                  # Stripe 決済キャンセルリダイレクト
```

**ステータス遷移定義:**

```
anti_social_checks.status の遷移:
  payment_pending ──(Webhook: checkout.session.completed)──→ paid
  payment_pending ──(Webhook: checkout.session.expired)────→ レコード保持、再申請可
  paid ─────────────(Admin: approve)───────────────────────→ approved
  paid ─────────────(Admin: reject)────────────────────────→ rejected

  ※ `under_review` ステータスは廃止。`paid` が実質的な「審査待ち」状態。
    管理者は `paid` の申請を直接承認/却下する。中間状態は不要。

companies.anti_social_check_status の遷移:
  none ──(Webhook: checkout.session.completed)──→ pending（審査待ち）
  pending ──(Admin: approve)──→ verified
  pending ──(Admin: reject)───→ failed
  verified ──(Cron: 期限切れ)──→ none
  failed ──(再申し込み + 決済完了)──→ pending
```

**フロー:**

```
企業管理者
  ↓ 申し込みボタン
POST /api/antisocial-check/apply
  ↓ Stripe Checkout Session 作成
  ↓ anti_social_checks INSERT (status='payment_pending')
  ↓ クライアントリダイレクト → Stripe Checkout ページ
  ↓ 決済完了
POST /api/webhooks/stripe (checkout.session.completed)
  ↓ 検証: payment_status === 'paid', metadata.anti_social_check_id 必須
  ↓ anti_social_checks.status = 'paid'
  ↓ companies.anti_social_check_status = 'pending'
  ↓
運営管理者が /admin/antisocial-checks で確認（status='paid' の一覧）
  ↓ 承認 or 却下
POST /api/admin/antisocial-checks/[id]/approve
  ↓ anti_social_checks.status = 'approved'
  ↓ anti_social_checks.expires_at = NOW() + 1 year
  ↓ companies.anti_social_check_status = 'verified'
  ↓ companies.anti_social_check_expires_at = NOW() + 1 year
  ↓ 通知送信（in-app + LINE）
  ↓
毎日 Cron（UTC 01:00 = JST 10:00）
  ↓ 30日前通知: anti_social_expiring（べき等: 当日UTC基準で既通知企業はスキップ）
  ↓ 期限切れ: companies status → 'none', expires_at → NULL
  ↓ 期限切れ: anti_social_checks レコードは 'approved' のまま保持（履歴用）
```

**通知タイプの方針:**
- 承認/却下通知は **既存の `NotificationType` を拡張せず**、`createNotificationsForCompany` の `title`/`body` をカスタムで設定する。
  `type` は承認時 `'company_approved'`、却下時 `'company_rejected'` を流用。
- 期限通知は既存の `'anti_social_expiring'` を使用。

**`anti_social_checks` テーブルの必要性:**
- 決済の監査証跡（Stripe Session ID, Payment Intent ID, 金額）
- 審査履歴（誰がいつ承認/却下したか）
- 更新時に前回のチェック記録を保持（複数レコード可）
- `companies` テーブルの status/expires_at は「現在の状態サマリー」として維持

### 見送った案

**案 B: companies テーブルのカラムのみで管理**
- 理由: 決済記録・審査履歴が残らない。更新時に前回の情報が消える。Stripe の Payment Intent 追跡ができない

**案 C: Stripe Subscription（サブスクリプション）**
- 理由: 反社チェックは年1回の単発費用。サブスクにすると解約フロー・プロレーション等の複雑性が増す。MVPでは単発決済で十分

**案 D: 外部反社チェックAPI自動連携**
- 理由: 具体的なAPI仕様が未定。MVPでは運営手動審査で開始し、API連携は将来タスクで追加

## 影響範囲

| ファイル/領域 | 変更内容 |
|-------------|---------|
| `supabase/migrations/` | `anti_social_checks` テーブル作成 |
| `package.json` | `stripe` パッケージ追加 |
| `src/lib/stripe/` | Stripe クライアントユーティリティ（新規） |
| `src/lib/id.ts` | `antiSocialCheck: 'asc'` prefix 追加 |
| `src/types/domain.ts` | `AntiSocialCheck` interface 追加 |
| `src/app/api/antisocial-check/` | 申し込み API（新規） |
| `src/app/api/webhooks/stripe/` | Stripe Webhook ハンドラ（新規） |
| `src/app/api/admin/antisocial-checks/` | 管理者 API（新規） |
| `src/app/api/cron/` | 期限管理 Cron エンドポイント（新規） |
| `src/app/admin/antisocial-checks/` | 管理画面 UI（新規） |
| `src/app/antisocial-check/` | 決済成功/キャンセルページ（新規） |
| `src/components/admin/AdminSidebar.tsx` | ナビ項目追加 |
| `src/app/admin/page.tsx` | 統計カード追加 |
| `src/components/company/CompanyProfile.tsx` | 反社チェックセクション追加 |
| `src/components/search/BadgeDisplay.tsx` | 有効期限チェック追加 |
| `vercel.json` | Cron スケジュール追加 |
| `.env.example` | Stripe 環境変数追加 |

## サブタスク分割

本タスクは推定20+ファイルの変更を伴うため、3つのサブタスクに分割する。

| # | サブPlan | 概要 | 状態 |
|---|---------|------|------|
| 1 | [task29-antisocial-check-1_stripe-db-api.md](./2026-03-14_task29-antisocial-check-1_stripe-db-api.md) | DB テーブル作成、Stripe 基盤、申し込み API、Webhook | 完了 |
| 2 | [task29-antisocial-check-2_admin-management.md](./2026-03-14_task29-antisocial-check-2_admin-management.md) | 運営管理画面（反社チェック一覧・承認・却下） | 完了 |
| 3 | [task29-antisocial-check-3_company-ui-cron.md](./2026-03-14_task29-antisocial-check-3_company-ui-cron.md) | 企業側 UI、バッジ改善、期限管理 Cron、テスト | 未着手 |

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|-------|------|
| Stripe Webhook の署名検証失敗 | 高 | `STRIPE_WEBHOOK_SECRET` の設定確認。ローカルは `stripe listen --forward-to` で検証 |
| Stripe 決済成功だが Webhook 未達 | 中 | `anti_social_checks` テーブルに `stripe_checkout_session_id` を事前保存。管理者が手動で確認可能 |
| Cron ジョブの二重実行 | 低 | べき等性設計（既に通知済みのチェックは再通知しない） |
| 期限切れ処理中のエラー | 低 | 各企業の処理を独立させ、1社のエラーが他に影響しない |
| Stripe テスト環境と本番の切り替え | 中 | 環境変数で完全に分離。テストキー/本番キー |

**ロールバック手順:**
- DB: `DROP TABLE IF EXISTS anti_social_checks CASCADE;`
- `companies` テーブルの `anti_social_check_status` / `anti_social_check_expires_at` は既存カラム（データのみリセット）
- Stripe Webhook: Stripe Dashboard から endpoint 削除
- コード: 新規ファイル削除 + 変更ファイル revert
- パッケージ: `npm uninstall stripe`

## テスト計画

各サブPlanに詳細を記載。概要:

### ユニットテスト
- 申し込み API: 認証チェック、企業ロール確認、重複申し込み防止
- Webhook: 署名検証、決済完了処理、ステータス更新
- Admin API: 承認/却下フロー、楽観的ロック、通知送信
- Cron: 30日前通知、期限切れ処理

### 統合テスト
- 申し込み → 決済 → 承認 → バッジ表示の E2E フロー

## Stripe 運用手順

### 事前準備（デプロイ前に必要）
1. **Stripe Dashboard で Product + Price を作成**:
   - Product: 「反社チェック」（one-time）
   - Price: 金額を設定（JPY）
   - 作成した Price ID を `STRIPE_ANTISOCIAL_CHECK_PRICE_ID` に設定
2. **Stripe Webhook endpoint を登録**:
   - URL: `https://<domain>/api/webhooks/stripe`
   - Events: `checkout.session.completed`, `checkout.session.expired`
   - Signing secret を `STRIPE_WEBHOOK_SECRET` に設定
3. **ローカル開発時の検証**:
   ```bash
   stripe listen --forward-to localhost:3000/api/webhooks/stripe
   ```
   → ターミナルに表示される `whsec_...` を `.env.local` の `STRIPE_WEBHOOK_SECRET` に設定

## 未決事項

1. **反社チェック料金**: 金額未定。環境変数 `ANTISOCIAL_CHECK_PRICE_JPY` で設定可能にする（デフォルト仮値: 10,000円）
2. **有効期限の具体的な日数**: 要件は「例：1年」。365日で実装し、環境変数で変更可能にするか
3. **却下時の返金フロー**: MVP では手動返金（Stripe Dashboard）。自動返金は将来タスク
4. **再申し込み条件**: `failed` 状態から再申し込みを許可するか。現設計では許可する
5. **Stripe の商品/価格設定**: Stripe Dashboard で事前に Product + Price を作成 → 環境変数 `STRIPE_ANTISOCIAL_CHECK_PRICE_ID` で Price ID を指定する方式を採用。Price ID 未設定時は `ANTISOCIAL_CHECK_PRICE_JPY` から動的に line_items を構築（Price ID 優先）

## codex-delegate レビュー結果（plan-reviewer）

**Verdict: NEEDS WORK** → 指摘を反映して修正済み

修正内容:
1. **ステータス遷移定義を追加**: `anti_social_checks.status` と `companies.anti_social_check_status` の遷移図を明記。`under_review` ステータスを廃止し、`paid` を審査待ち状態として使用
2. **同一企業の同時申請防止**: DB 部分ユニーク制約（`company_id` + アクティブステータス）を Sub 1 に追加
3. **通知タイプの方針を確定**: 承認/却下は `company_approved`/`company_rejected` を流用（title/body でカスタム）、期限通知は既存 `anti_social_expiring` を使用
4. **Stripe Webhook 検証条件を明記**: `payment_status === 'paid'`、`metadata.anti_social_check_id` 必須、不足時はログ出力のみ
5. **Stripe 運用手順を追加**: Price 作成、Webhook endpoint 登録、`stripe listen` でのローカル検証
6. **Price ID vs Price JPY の優先順位を明記**: Price ID があれば必ず使用、無ければ unit_amount で構築
7. **checkout.session.expired の扱いを明記**: レコード保持、再申請可
8. **Edge cases 対応**: 決済完了前の企業ステータス変更、metadata 不足、管理者同時操作競合、NULL expires_at の verified レコード
9. **30日前通知のべき等性基準日**: UTC 日付で判定、既通知企業はスキップ
10. **期限切れ時の anti_social_checks レコード**: `approved` のまま保持（履歴用）
