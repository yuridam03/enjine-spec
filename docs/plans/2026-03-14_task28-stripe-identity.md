# Task 28: Stripe Identity 本人確認実装 Plan

**日付:** 2026-03-14
**タグ:** stripe, identity, verification, webhook, badge
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

Requirement 13: 企業の管理者（運営代表者）が Stripe Identity を利用して免許証による本人確認を任意で実施できるようにする。本人確認済み企業には認証済みバッジを表示し、信頼性を証明する。

既存の `engine/`（NestJS + Firebase Functions）に Stripe Identity 実装があるが、現行 Next.js アプリ（`src/`）にはまだ統合されていない。DB スキーマ・型定義・バッジ表示コンポーネント・検索フィルターは既に整備済みのため、本タスクでは **API 層（セッション作成 + Webhook 受信）、UI（本人確認開始ボタン）、通知連携** を実装する。

### Requirement 13 AC 対応表

| AC | 内容 | 現状 | 本タスクでの対応 |
|----|------|------|-----------------|
| AC 1 | 企業の管理者が Stripe Identity で本人確認を実施 | 未実装 | セッション作成 API + UI ボタン |
| AC 2 | ホスト型 UI で免許証撮影・提出 | 未実装 | Stripe hosted UI へのリダイレクト |
| AC 3 | 検証結果（verified/unverified）をシステムに反映 | DB カラムのみ存在 | Webhook で status 更新 |
| AC 4 | 認証済みバッジがプロフィールに表示 | **実装済み**（BadgeDisplay） | 検証のみ |
| AC 5 | 一覧・検索結果でもバッジ表示 | **実装済み**（CompanySearchCard） | 検証のみ |
| AC 6 | 認証済み企業のみで絞り込み検索 | **実装済み**（SearchFilters + RPC） | 検証のみ |
| AC 7 | 管理画面で状態表示（未実施/審査中/認証済み/失敗） | raw 値表示のみ | ラベル日本語化 |

## 非ゴール（今回やらないこと）

- 反社チェック（Req 14 — 別タスク）
- Stripe 決済・サブスクリプション管理（既存 engine/ の範囲）
- Stripe Identity の再認証（一度 verified なら永続）
- admin による手動ステータス変更 UI
- Webhook のリトライキュー / 永続化（MVP ではインラインで処理）

## 関連する過去 plan

- `2026-03-13_stripe-prefix-id.md` — Prefix ID 体系。`stripe_identity_session_id` は Stripe 外部 ID のため変更対象外と明記
- `2026-03-13_task8-company-crud-api.md` — 企業 API 設計パターン（認証・認可・レスポンス形式）
- `2026-03-13_task25-company-approval.md` — 管理画面の企業詳細ページ設計
- `2026-03-13_task23-line-notification.md` — LINE 通知の実装パターン

## 前提条件・制約

- **Stripe SDK 未導入**: `package.json` に `stripe` パッケージがない → インストールが必要
- **DB スキーマ済み**: `companies.identity_verification_status`（TEXT, DEFAULT 'none'）、`companies.stripe_identity_session_id`（TEXT, nullable）が作成済み
- **型定義済み**: `VerificationStatus = 'none' | 'pending' | 'verified' | 'failed'` が `src/types/domain.ts` に定義済み
- **バッジ表示済み**: `BadgeDisplay.tsx` が `identityVerificationStatus === 'verified'` で「本人確認済」バッジを表示する実装が完了済み
- **検索フィルター済み**: `search_companies_and_users` RPC 関数に `p_identity_verified` パラメータ済み
- **認証方式**: カスタム JWT（jose）+ `getCurrentUser()` パターン
- **DB 操作**: `createAdminClient()`（service_role）使用
- **環境変数**: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` を `.env.local` に追加が必要
- **本人確認の主体**: 企業の `admin` ロールユーザーのみ実施可能（AC 1「企業の管理者（運営代表）」）
- **Stripe Identity session type**: `document`（免許証 = driving_license）
- **参考実装**: `engine/apps/server/src/apps/liff/stripe/stripe.service.ts` の `createIdentifySession()` メソッド

## 設計方針

### 採用案: Next.js API Routes + Stripe Hosted UI

Stripe Identity のホスト型 UI（Stripe が提供する検証ページ）を利用する。ユーザーは API 呼び出しでセッション URL を取得し、Stripe のページで免許証を撮影・提出する。完了後は Webhook で結果を受信する。

**フロー:**

```
[企業管理者] → [本人確認ボタン] → POST /api/identity/create-session
    → Stripe API: identity.verificationSessions.create()
    → DB: status='pending', session_id 保存
    → Response: { url: "https://verify.stripe.com/..." }
    → ブラウザリダイレクト → Stripe Hosted UI
    → [免許証撮影・提出]
    → Stripe 検証処理（非同期）
    → Webhook: identity.verification_session.verified / .requires_input
    → POST /api/webhooks/stripe
    → DB: status='verified' or 'failed'
    → 通知送信（LINE + in-app）
    → [バッジ表示]
```

### Webhook イベント処理

| Stripe Event | DB status | 通知 |
|---|---|---|
| `identity.verification_session.verified` | `verified` | 「本人確認が完了しました」 |
| `identity.verification_session.requires_input` | `failed` | 「本人確認に失敗しました。再度お試しください」 |
| `identity.verification_session.canceled` | `failed` | 「本人確認がキャンセルされました」 |
| `identity.verification_session.expired` | `failed` | 「本人確認の有効期限が切れました。再度お試しください」 |

- `identity.verification_session.created` / `.processing` は受け取るが DB 更新不要（`pending` のまま）
- Webhook 署名検証は `stripe.webhooks.constructEvent()` を使用
- 冪等性: `stripe_identity_session_id` の一致チェック + ステータス遷移の妥当性チェック
- **ステータス遷移ガード**: `verified` 済みの企業が遅延イベント（requires_input 等）で downgrade されないよう、`handleRequiresInput` / `handleCanceled` / `handleExpired` で `verified` チェックを行う

### セキュリティ

- **Webhook**: JWT 認証なし。Stripe 署名検証（`stripe-signature` ヘッダー + `STRIPE_WEBHOOK_SECRET`）で保護
- **セッション作成 API**: JWT 認証 + phone_verified + company_id + admin ロール + active 企業ステータス
- **二重実行防止**: `identity_verification_status` が `pending` の場合はセッション作成を拒否。ただし `pending` が長期間（Stripe セッション有効期限超過後）の場合は再作成を許可する
- **Node.js ランタイム**: Stripe SDK は Node.js 専用のため、Stripe を使う API Route に `export const runtime = 'nodejs'` を明示（Edge Runtime 回避）
- **raw body**: Webhook 署名検証には raw body（Buffer）が必要 → Next.js App Router では `request.text()` で取得

### 見送った案

**案 B: Stripe.js + Embedded UI**
- フロントエンドに `@stripe/stripe-js` を追加し、埋め込みフォームで本人確認
- 見送り理由: AC 2 が「ホスト型 UI を利用」と明記。hosted UI の方が PCI 準拠・メンテナンス不要

**案 C: Webhook なしでポーリング**
- フロントエンドから定期的にセッション状態を API で取得
- 見送り理由: リアルタイム性が劣る、不要な API コールが増える、Stripe 推奨は Webhook

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/lib/stripe/client.ts` | Stripe SDK 初期化 |
| `src/app/api/identity/create-session/route.ts` | セッション作成 API |
| `src/app/api/webhooks/stripe/route.ts` | Stripe Webhook 受信 |
| `src/components/company/IdentityVerificationSection.tsx` | 本人確認セクション UI |
| `src/__tests__/unit/stripe/webhook.test.ts` | Webhook ハンドラのユニットテスト |
| `src/__tests__/unit/components/company/IdentityVerificationSection.test.tsx` | UI テスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `package.json` | `stripe` パッケージ追加 |
| `src/middleware.ts` | `/api/webhooks/` を認証除外に追加 |
| `src/types/domain.ts` | `NotificationType` に `identity_verified`, `identity_failed` 追加 |
| `src/lib/notifications/line-templates.ts` | 本人確認関連テンプレート追加 |
| `src/lib/notifications/templates.ts` | 本人確認関連テンプレート追加 |
| `src/components/company/CompanyProfile.tsx` | IdentityVerificationSection の組み込み |
| `src/app/admin/companies/[id]/page.tsx` | ステータス日本語ラベル化 |

### 変更しないファイル（既に実装済み）

- `src/components/search/BadgeDisplay.tsx` — バッジ表示ロジック済み
- `src/components/search/SearchFilters.tsx` — 絞り込みフィルター済み
- `supabase/migrations/` — DB カラム済み
- `src/types/database.ts` — 自動生成で変更なし
- `src/lib/companies/helpers.ts` — レスポンス変換済み

## サブタスク分割

推定ステップ数: 9、推定変更ファイル数: 13 → **分割必須**

| # | サブ Plan | 概要 | 状態 |
|---|----------|------|------|
| 1 | [docs/plans/2026-03-14_task28-stripe-identity-1_foundation-api.md](./2026-03-14_task28-stripe-identity-1_foundation-api.md) | Stripe SDK 導入 + セッション作成 API + Middleware 更新 | 完了 |
| 2 | [docs/plans/2026-03-14_task28-stripe-identity-2_webhook-notification.md](./2026-03-14_task28-stripe-identity-2_webhook-notification.md) | Webhook 受信 + 通知連携（LINE + in-app） | 完了 |
| 3 | [docs/plans/2026-03-14_task28-stripe-identity-3_ui-tests.md](./2026-03-14_task28-stripe-identity-3_ui-tests.md) | 本人確認 UI + 管理画面ラベル + テスト | 完了 |

## リスクとロールバック

| リスク | 影響度 | 対策 |
|-------|--------|------|
| Stripe API キーが未設定で API 呼び出し失敗 | 高 | 起動時ではなく呼び出し時に初期化。キー未設定時は明確なエラーメッセージ |
| Webhook 署名検証失敗 | 高 | raw body の取得方法を検証。Next.js App Router 固有の挙動に注意 |
| Webhook の遅延・未到達 | 中 | ユーザーが `/company` に戻った時にも最新 status を DB から取得して表示（ポーリング不要だが、ページリロードで反映される） |
| 二重セッション作成 | 低 | `pending` ステータスチェックで防止 |
| `requires_input` の解釈 | 低 | Stripe ドキュメントに従い `failed` として扱う。再試行は新規セッション作成で対応 |

### ロールバック

- `git revert` で全変更を元に戻せる
- DB スキーマ変更なし（カラム既存）
- Stripe Dashboard 側のセッションは放置で問題なし（自動期限切れ）

## テスト計画

### ユニットテスト

- Webhook 署名検証（有効 / 無効 / missing header）
- Webhook イベントハンドリング（verified → status 更新、requires_input → failed）
- セッション作成 API（認可チェック: 未認証 / non-admin / pending 中 / 正常系）
- IdentityVerificationSection（状態ごとの表示: none / pending / verified / failed）
- 管理画面ステータスラベル日本語化

### 統合テスト

- POST /api/identity/create-session: 正常系（admin + active 企業）
- POST /api/identity/create-session: 異常系（未認証 / member ロール / provisional 企業 / already pending）
- POST /api/webhooks/stripe: verified イベント → DB 更新 + 通知
- POST /api/webhooks/stripe: requires_input イベント → DB 更新 + 通知
- POST /api/webhooks/stripe: 署名不正 → 400

### 手動検証

- Stripe Test Mode でセッション作成 → URL 遷移確認
- Webhook の受信確認（`stripe listen --forward-to` で開発環境テスト）
- バッジ表示の E2E 確認

## 未決事項

1. **Stripe API バージョン**: `engine/` では `2024-04-10` を使用。新規コードでは npm パッケージにバンドルされた API バージョンをそのまま使用する（`apiVersion` をコンストラクタに渡さず SDK デフォルトに従う）
2. **allowed_types**: `engine/` では `['passport', 'id_card', 'driving_license']` を許可。日本の建設業界では運転免許証が一般的 → 同様に3種を許可
3. **return_url**: Stripe 検証完了後の戻り先 URL → `/company`（企業プロフィールページ）
4. **Webhook URL の公開**: 開発環境では `stripe listen` CLI で localhost 転送。本番では `/api/webhooks/stripe` を公開エンドポイントとする
5. **既存 `engine/` の Stripe 設定との共存**: 環境変数名が異なる可能性 → `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` で統一

## codex-delegate レビュー結果

**Verdict: NEEDS WORK** → 以下の指摘を反映済み:

| 指摘 | 対応 |
|------|------|
| pending 長期間時の再試行手順がない | セッション作成 API に pending タイムアウト判定を追加。Stripe セッション有効期限超過後は再作成許可 |
| API バージョン方針が親 Plan と Sub1 で矛盾 | SDK デフォルト（バンドル版）を使用する方針に統一。コンストラクタに `apiVersion` を渡さない |
| `canceled` / `expired` イベントの扱いが未定義 | Webhook イベント処理表に追加。いずれも `failed` 扱い + 通知あり |
| Webhook 未達で `pending` 固定 | ユーザー回復導線: `/company` リロードで最新状態表示 + pending タイムアウト後の再試行許可 |
| `session.url` が null の場合のハンドリング | Sub1 Step 3 に null チェック追加 |
| `export const runtime = 'nodejs'` 未指定 | Stripe 使用 route.ts に明示。Edge Runtime 回避 |
| `handleRequiresInput` が verified を downgrade する可能性 | ステータス遷移ガード: `verified` 済みなら更新スキップ |
| Webhook テストの署名生成方法未記載 | Sub3 テスト計画に `stripe.webhooks.generateTestHeaderString` を明記 |
| Props 型が既存 domain 型と未整合 | Sub3 で `VerificationStatus` / `UserRole` 型を使用する旨を明記 |
| 未知 status のデフォルト表示テストなし | Sub3 テストに追加 |
