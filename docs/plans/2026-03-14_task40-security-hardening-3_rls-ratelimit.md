# Task 40-3: RLSポリシー最終レビュー・レート制限拡張

**日付:** 2026-03-14
**タグ:** security, rls, rate-limit, access-control
**ステータス:** 未着手
**親Plan:** docs/plans/2026-03-14_task40-security-hardening.md

---

## 背景 / 目的

Requirement 12 AC 3（企業データへのアクセスは所属ユーザーのみに制限される）を最終検証し、レート制限を一般APIルートに拡張する。

現状:
- RLS: 13テーブル全てにRLS有効。ポリシーは概ね適切だが最終レビュー必要
- レート制限: SMS/認証系（6エンドポイント）のみ適用。インメモリ実装

## 非ゴール

- Redis ベースの分散レート制限（将来のスケール対応時）
- RLSの根本的な再設計
- Supabase Authへの移行

## 関連する過去plan

- `2026-03-14_task40-security-hardening.md` — 親Plan
- `2026-03-12_phase1-foundation.md` — RLS初期設計
- lessons.md — UPDATE WITH CHECK制約の学び、RLS再帰問題

## 前提条件・制約

- prefix ID体系に移行済み（TEXT型）
- RLSヘルパー関数: `requesting_user_id()`, `requesting_user_company_id()`
- `requesting_user_company_id()` は SECURITY DEFINER + row_security=off で再帰回避済み
- 現在のレート制限: `src/lib/auth/rate-limit.ts`（インメモリMap）
- **Vercelサーバレス環境**: 各リクエストが異なるインスタンスで処理される可能性がある。インメモリレート制限はインスタンス単位でしか効かない

## 設計方針

### RLSレビュー方針

lessons.mdの学びに基づき、以下の観点で全テーブルのRLSポリシーを検証する：

1. **UPDATE WITH CHECK**: UPDATEポリシーに `WITH CHECK` が設定されているか
   - 例: usersテーブルで自分のroleやcompany_idを勝手に変更できないか
2. **企業隔離**: company_idベースのアクセス制御が正しいか
3. **ステータス遷移の制御**: status変更が不正にできないか
4. **配列カラムの操作**: participant_user_ids, assigned_user_ids等の配列操作で権限昇格できないか

### レビュー対象テーブル

| テーブル | 重点確認事項 |
|---------|------------|
| companies | UPDATE WITH CHECK: status, receiving_interest等の不正変更防止 |
| users | UPDATE WITH CHECK: role, company_id の不正変更防止 |
| construction_records | 他ユーザーのレコードCRUD防止 |
| user_availability | 他ユーザーの日程変更防止 |
| projects | 他社案件の変更防止、ステータス不正遷移 |
| applications | 他社応募の操作防止、ステータス不正変更 |
| chat_rooms | participant_user_ids の不正操作 |
| messages | 他チャットルームへの投稿防止 |
| notifications | 他ユーザーの通知操作防止 |
| reviews | 自社→自社レビュー防止、rating範囲 |
| job_postings | 他社求人の変更防止、ステータス不正遷移 |
| referrals | service_roleのみ（ポリシーなし = 正しい） |
| sms_verification_codes | service_roleのみ（ポリシーなし = 正しい） |

### レート制限拡張方針

#### サーバレス環境でのインメモリ制限の受容判断

Vercelサーバレスでは、インメモリMapはインスタンス単位でリセットされるため、厳密なレート制限にはならない。

**受容する理由:**
- 現段階はMVP/初期ローンチ。大規模攻撃の可能性は低い
- SMS/認証系（最もクリティカル）は既にレート制限済み
- RLSが第二防壁として機能している
- Redis導入は本番スケール対応時に検討（非ゴールに記載済み）

**軽減策:**
- Vercelの同一関数はウォームインスタンスが再利用されるため、短時間の連続リクエストには効果がある
- 将来的にはVercel KV（Redis互換）またはUpstash Redisに移行する

#### 適用方式: API Route内で適用（middleware.tsではない）

**middleware.tsではなく各API Route内で `checkRateLimit()` を呼ぶ方式を採用する。**

理由:
- middleware.tsはEdge Runtimeで動作する。Edge環境ではNode.js APIの一部が使えない
- middleware.tsに全ルートのレート制限ロジックを集約すると、認証ロジックとの混在で複雑化
- API Route内であればNode.js Runtimeが使え、既存の `checkRateLimit()` がそのまま使える
- ルートごとに閾値を柔軟に設定できる

#### 適用ルート

| カテゴリ | 制限 | 理由 |
|---------|------|------|
| 一般CRUD POST | 30/分 per IP | 大量データ投入防止 |
| 一般CRUD PATCH/PUT | 60/分 per IP | 通常操作に影響なし |
| 一般CRUD GET | 制限なし | 読み取りのみ。過負荷はVercel側で制御 |
| admin操作 | 30/分 per IP | 管理操作の制限 |
| search | 30/分 per IP | 検索過負荷防止 |
| webhook | レート制限なし | Stripe側で制御。署名検証で保護 |
| cron | レート制限なし | Bearerトークンで保護 |

#### IP取得方法（Vercel環境）

```typescript
function getClientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'unknown'
}
```

Vercelでは `x-forwarded-for` が自動設定される。最初のIPがクライアントIP。

#### 除外ルート

以下のルートにはレート制限を適用しない：
- `/_next/*` — 静的アセット（middleware matcherで既に除外されている）
- `/api/webhooks/*` — Stripe webhook（署名検証で保護）
- `/api/cron/*` — 定期実行（Bearerトークンで保護）
- `/favicon.ico`, `/robots.txt`, `/sitemap.xml` — 静的リソース

## 実装ステップ

### Step 1: RLSポリシーの網羅的レビュー
- `supabase/migrations/20260312000015_create_rls_policies.sql` を精読
- 後続マイグレーションでRLS変更がないか確認
- 全テーブルのUPDATE WITH CHECK を確認
- 企業隔離・ステータス遷移・配列操作の脆弱性チェック
- 不足・不備があればマイグレーションファイルを作成

### Step 2: RLSポリシーの修正（必要な場合） ★コミットポイント
- Step 1で発見した問題を修正するマイグレーションを作成
- `supabase db reset` で検証
- RLS統合テストで検証

### Step 3: レート制限ヘルパーの拡張 ★コミットポイント
- `src/lib/auth/rate-limit.ts` に以下を追加:
  - `getClientIp(request)` — Vercel環境対応のIP取得関数
  - `apiRateLimit(request, config)` — API Route用のレート制限ラッパー
  - 429レスポンスのフォーマット統一（`Retry-After` ヘッダー付き）
- TTLベースのクリーンアップ: リクエスト処理時に確率的に古いエントリを削除（`Math.random() < 0.01` で1%の確率でクリーンアップ実行）
- Mapサイズ上限: 10,000エントリを超えたら最古のエントリから削除

### Step 4: 各API Routeにレート制限を適用 ★コミットポイント
- 高優先度: admin操作ルート（POST/PATCH）
- 中優先度: 一般CRUD POST ルート
- 低優先度: search ルート
- 各ルートのハンドラ冒頭で `apiRateLimit()` を呼び、429の場合は早期リターン

### Step 5: テスト・セルフレビュー ★コミットポイント
- RLSポリシーの統合テスト（不正アクセスシナリオ）
- レート制限の動作テスト（閾値超過時の429応答、Retry-Afterヘッダー確認）
- `npm run verify` 通過確認
- diff読み

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|--------|------|
| RLSポリシー変更で既存機能が壊れる | 中 | supabase db resetで検証、統合テスト |
| レート制限が厳しすぎて正常利用に影響 | 低 | 閾値を緩めに設定、段階的に調整 |
| インメモリMapのメモリリーク | 低 | 確率的クリーンアップ + サイズ上限で対策 |
| サーバレスでレート制限が効かない | 中 | SMS/認証は既に保護済み。一般CRUDはRLSが防壁。将来Redis化 |

**ロールバック**:
- RLS: マイグレーションをrevertし、db reset
- レート制限: API Route内の `apiRateLimit()` 呼び出しを削除
