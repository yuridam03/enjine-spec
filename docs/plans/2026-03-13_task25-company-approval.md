# Task 25: 企業承認機能実装

## 背景 / 目的

運営管理者が仮登録企業を審査し、承認・差し戻し・停止の操作を行う機能を実装する。
建設業界マッチングプラットフォームの品質と安全性を維持するために、
企業が `provisional`（仮登録）から `active`（本登録）に昇格するには運営承認が必須（Req 2.14）。

- **承認**: `provisional` → `active`（全機能利用可能に）
- **差し戻し**: `provisional` のまま `rejection_reason` を設定（企業側に修正を促す）
- **停止**: `active` or `provisional` → `suspended`（問題のある企業を凍結）

## 非ゴール（今回やらないこと）

- Task 24（管理ダッシュボード基盤・管理者認証）の実装自体 → 前提として存在する想定
- Task 26（案件審査機能）
- 求人審査機能（Task 33）
- 企業の `suspended` → `active` への復帰フロー（Req 15 に明記なし、将来タスクで検討）
- 企業一覧の高度なページネーション（初期は全件取得、件数増加時に対応）

## 関連する過去 plan

| Plan | 関連内容 |
|------|---------|
| [task8-company-crud-api](./2026-03-13_task8-company-crud-api.md) | 企業 CRUD API パターン、getCurrentUser() 認証パターン、RPC による原子操作 |
| [task9-company-management-ui](./2026-03-13_task9-company-management-ui.md) | 企業管理 UI パターン、画像アップロード |
| [task22-in-app-notification](./2026-03-13_task22-in-app-notification.md) | 通知作成パターン（fire-and-forget）、NotificationType 定義 |
| [task23-line-notification](./2026-03-13_task23-line-notification.md) | LINE 通知送信パターン、テンプレート方式 |
| [task15-project-crud-api](./2026-03-13_task15-project-crud-api.md) | ステータス遷移の楽観的ロック、レスポンスフォーマット |

## 前提条件・制約

### Task 24 からの前提（管理ダッシュボード基盤）

Task 25 は以下が Task 24 で整備済みであることを前提とする:

1. **プラットフォーム管理者の認証機構**
   - `users` テーブルに `is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE` カラム追加（またはそれに相当する機構）
   - マイグレーション済み
2. **管理者ルートガード**
   - `middleware.ts` に `/admin` ルートの保護追加（`is_platform_admin` チェック）
   - または `requirePlatformAdmin()` ヘルパー関数
3. **管理画面レイアウト**
   - `src/app/admin/layout.tsx`（サイドバー・ナビゲーション）
   - `src/app/admin/page.tsx`（ダッシュボード概要）
4. **JWT ペイロード拡張**
   - `JWTPayload` に `is_platform_admin: boolean` フィールド追加

**Task 24 が未実装の場合**: 本タスクの実装ステップ 1 で最低限のプラットフォーム管理者認証基盤を構築する。

### DB スキーマ制約

- `companies.status`: `'provisional' | 'active' | 'suspended'`（design.md 準拠）
- `companies.rejection_reason`: `TEXT`（差し戻し理由格納用、既存カラム）
- `notifications` テーブル: INSERT は `service_role` のみ（RLS ポリシー設計）
- `NotificationType`: `'company_approved'` / `'company_rejected'` は既に定義済み

### 既存コードベースの制約

- API 認証パターン: `getCurrentUser()` → null チェック → `phone_verified` チェック
- DB 操作: `createAdminClient()`（service_role）で RLS バイパス
- レスポンス形式: snake_case → camelCase 変換、`{ error: string }` エラー形式
- `UserRole` は `'admin' | 'member'`（企業内ロール）であり、プラットフォーム管理者とは別概念

## 設計方針

### 採用案: プラットフォーム管理者フラグ + Admin API Routes

**構成:**

```
src/app/admin/companies/
├── page.tsx                    # 仮登録企業一覧画面
└── [id]/
    └── page.tsx                # 企業情報審査画面

src/app/api/admin/companies/
├── route.ts                    # GET: 企業一覧（フィルタ・検索付き）
└── [id]/
    ├── route.ts                # GET: 企業詳細取得
    ├── approve/route.ts        # POST: 承認
    ├── reject/route.ts         # POST: 差し戻し
    └── suspend/route.ts        # POST: 停止
```

**認証フロー:**
1. ミドルウェアで `/admin` パスに対し JWT の `is_platform_admin` をチェック
2. API Routes でも `requirePlatformAdmin()` で二重チェック（防御的プログラミング）
3. `createAdminClient()` で RLS バイパスして DB 操作

**通知連携:**
- 承認/差し戻し時に対象企業の全ユーザーへ通知送信
- fire-and-forget パターン（Task 22 設計準拠）
- `company_approved` / `company_rejected` の NotificationType 使用
- LINE 通知も同時送信（Task 23 の `sendLineNotification` 活用）

### 見送った案

**案 B: 環境変数ベースの管理者 ID リスト**
- `ADMIN_USER_IDS=uuid1,uuid2` で管理
- 理由: DB に管理者情報がないため監査が困難。管理者の追加/削除に再デプロイ必要

**案 C: 別テーブル `platform_admins`**
- 理由: 既存の `users` テーブルに `is_platform_admin` を追加する方がシンプル。管理者数は極めて少数で、別テーブルのメリットが薄い

## 影響範囲

| ファイル/領域 | 変更内容 |
|-------------|---------|
| `supabase/migrations/` | `is_platform_admin` カラム追加（Task 24 の前提が未実装の場合） |
| `src/lib/auth/jwt.ts` | `JWTPayload` に `is_platform_admin` 追加（Task 24 の前提が未実装の場合） |
| `src/middleware.ts` | `/admin` ルートガード追加（Task 24 の前提が未実装の場合） |
| `src/lib/admin/auth.ts` | `requirePlatformAdmin()` ヘルパー（新規） |
| `src/app/api/admin/companies/` | 企業一覧・詳細取得・承認・差し戻し・停止 API（新規） |
| `src/app/admin/companies/` | 企業一覧画面・審査画面（新規） |
| `src/lib/notifications/` | 通知送信サービス関数（Task 22/23 実装に依存） |
| `src/types/domain.ts` | 管理者向けレスポンス型追加 |

## 実装ステップ

### Step 1: プラットフォーム管理者認証基盤（Task 24 未実装時のみ）
- [ ] `is_platform_admin` カラムを `users` テーブルに追加するマイグレーション作成
- [ ] `JWTPayload` に `is_platform_admin` フィールド追加
- [ ] LINE callback の JWT 発行ロジックで `is_platform_admin` をペイロードに含める
- [ ] `middleware.ts` に `/admin` ルートガード追加（`is_platform_admin === true` 必須）
- [ ] `src/lib/admin/auth.ts` に `requirePlatformAdmin()` ヘルパー作成

### Step 1.5: 管理者初期付与手順
- [ ] 管理者ユーザーの `is_platform_admin` を `TRUE` に設定するための運用手順を文書化
- [ ] シード SQL を用意（ローカル開発用）:
  ```sql
  -- supabase/seed.sql に追記
  UPDATE users SET is_platform_admin = TRUE WHERE line_user_id = '<管理者のLINE User ID>';
  ```
- [ ] 本番環境では Supabase Dashboard の SQL Editor から手動実行する運用とする
- [ ] 管理者フラグ付与後、再ログインして JWT に `is_platform_admin: true` が含まれることを確認

**ここでコミット可能**

### Step 2: 企業一覧 API（管理者用）
- [ ] `GET /api/admin/companies` エンドポイント作成
- [ ] クエリパラメータ:
  - `status`（`provisional` / `active` / `suspended`）、デフォルトは `provisional`
  - `search`（企業名の部分一致検索、Req 15.8「管理・検索できる」対応）
- [ ] `requirePlatformAdmin()` で認証チェック
- [ ] `createAdminClient()` で企業一覧取得（RLS バイパス）
- [ ] 検索: `search` パラメータがある場合 `.ilike('name', '%${search}%')` でフィルタ（SQL インジェクション防止: Supabase クライアントが自動エスケープ）
- [ ] レスポンス: `{ companies: AdminCompanyListItem[] }`
- [ ] ソート: `created_at DESC`（新しい順）

**レスポンス型:**
```typescript
interface AdminCompanyListItem {
  id: string
  name: string
  address: string          // companies.address
  contactInfo: string      // companies.contact_info
  status: CompanyStatus
  rejectionReason: string | null  // companies.rejection_reason
  createdAt: string        // ISO 8601 形式
}
```

### Step 2.5: 企業詳細取得 API（管理者用）
- [ ] `GET /api/admin/companies/[id]` エンドポイント作成
- [ ] `requirePlatformAdmin()` で認証チェック
- [ ] `createAdminClient()` で企業詳細取得（RLS バイパス、全カラム）
- [ ] 存在しない場合は 404
- [ ] レスポンス: `{ company: AdminCompanyDetail }`
- [ ] Step 8（審査画面 UI）はこの API からデータ取得する

**レスポンス型:**
```typescript
interface AdminCompanyDetail {
  id: string
  name: string
  address: string
  contactInfo: string
  constructionLicenseNumber: string | null
  strengths: string | null
  specialties: string | null
  logoUrl: string | null
  photoUrls: string[]
  status: CompanyStatus
  receivingInterest: ReceivingInterest
  identityVerificationStatus: VerificationStatus
  antiSocialCheckStatus: VerificationStatus
  referralCode: string
  referralCount: number
  referralBadge: ReferralBadge | null
  averageRating: number
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
}
```

### Step 3: 企業承認 API
- [ ] `POST /api/admin/companies/[id]/approve` エンドポイント作成
- [ ] `requirePlatformAdmin()` で認証チェック
- [ ] 対象企業の現在ステータスを確認（`provisional` のみ承認可能）
- [ ] `companies.status` を `'active'` に更新、`rejection_reason` を `null` にクリア
- [ ] 楽観的ロック: `.eq('status', 'provisional')` で同時操作を検出
- [ ] 対象企業の全ユーザーに `company_approved` 通知を送信（fire-and-forget）
- [ ] レスポンス: `{ company: { id, name, status } }`

**ステータス遷移図:**
```
provisional ──(approve)──→ active
provisional ──(reject)───→ provisional (+ rejection_reason)
provisional ──(suspend)──→ suspended
active ──────(suspend)──→ suspended
```

### Step 4: 企業差し戻し API
- [ ] `POST /api/admin/companies/[id]/reject` エンドポイント作成
- [ ] `requirePlatformAdmin()` で認証チェック
- [ ] リクエストボディ: `{ reason: string }`（必須、`trim()` 後 1〜1000 文字。空白のみは 400）
- [ ] 対象企業の現在ステータスを確認（`provisional` のみ差し戻し可能）
- [ ] 楽観的ロック: `.eq('status', 'provisional')` で同時操作を検出（更新件数 0 → 400）
- [ ] `companies.rejection_reason` に理由を設定（ステータスは `provisional` のまま）
- [ ] 対象企業の全ユーザーに `company_rejected` 通知を送信（理由を含む）
- [ ] レスポンス: `{ company: { id, name, status, rejectionReason } }`

### Step 5: 企業停止 API
- [ ] `POST /api/admin/companies/[id]/suspend` エンドポイント作成
- [ ] `requirePlatformAdmin()` で認証チェック
- [ ] 対象企業の現在ステータスを確認（`provisional` または `active` のみ停止可能、既に `suspended` は 400）
- [ ] 楽観的ロック: `.neq('status', 'suspended')` で同時操作を検出（更新件数 0 → 400）
- [ ] `companies.status` を `'suspended'` に更新
- [ ] レスポンス: `{ company: { id, name, status } }`
- [ ] ※停止時の通知送信は Req 15 に明記なし → 送信しない（将来要件で追加可能）

### Step 6: 通知送信サービス関数
- [ ] `src/lib/notifications/service.ts` に通知ヘルパー関数作成（Task 22 未実装の場合）
  ```typescript
  async function createNotificationsForCompanyUsers(
    companyId: string,
    type: NotificationType,
    title: string,
    body: string,
    referenceId?: string
  ): Promise<void>
  ```
- [ ] `createAdminClient()` で `users` テーブルから対象企業の全ユーザー取得
- [ ] 各ユーザーに `notifications` テーブルへ INSERT（service_role で RLS バイパス）
- [ ] 対象企業に所属ユーザーが 0 人の場合: 正常終了（空配列で INSERT スキップ、エラーにしない）
- [ ] LINE 通知送信（Task 23 実装に依存、未実装の場合は no-op + `console.warn('LINE notification not yet implemented')` で明示的にスキップ）
- [ ] エラーハンドリング: try-catch でラップし、失敗時はログ出力のみ（fire-and-forget）

### Step 7: 仮登録企業一覧画面（UI）
- [ ] `src/app/admin/companies/page.tsx` 作成
- [ ] データ取得: `GET /api/admin/companies?status=<tab>&search=<keyword>` を使用
- [ ] タブ切り替え UI: 「仮登録」「本登録」「停止」（デフォルト: 仮登録）
- [ ] 企業名検索フィールド（部分一致、Req 15.8 対応）
- [ ] 企業カード/テーブル表示: 企業名, 所在地, 登録日, 差し戻し理由（あれば表示）
- [ ] 企業名クリックで審査画面 (`/admin/companies/[id]`) に遷移
- [ ] ローディング状態・エラー状態の表示
- [ ] 空状態: 「仮登録企業はありません」等のメッセージ

### Step 8: 企業情報審査画面（UI）
- [ ] `src/app/admin/companies/[id]/page.tsx` 作成
- [ ] データ取得: `GET /api/admin/companies/[id]`（Step 2.5 の管理者詳細取得 API）を使用
- [ ] 企業詳細情報表示:
  - 企業名、所在地、連絡先、建設業許可番号
  - 強み、こだわり、得意分野
  - ロゴ・写真
  - 現在のステータス、登録日
  - 過去の差し戻し理由（あれば）
- [ ] 操作ボタン:
  - 「承認する」ボタン（`provisional` 時のみ表示）→ 確認ダイアログ → approve API 呼び出し
  - 「差し戻す」ボタン（`provisional` 時のみ表示）→ 理由入力モーダル → reject API 呼び出し
  - 「停止する」ボタン（`provisional` / `active` 時のみ表示）→ 確認ダイアログ → suspend API 呼び出し
- [ ] 操作成功後: トースト通知 + 企業一覧へ遷移（またはステータス更新表示）
- [ ] 操作失敗時: エラーメッセージ表示

**ここでコミット＆セッション区切り可**

### Step 9: テスト
- [ ] API ユニットテスト（Vitest）:
  - 承認: provisional → active 正常系、非 provisional は 400、未認証は 401、非管理者は 403
  - 差し戻し: reason 必須バリデーション、reason 文字数制限、通知送信確認
  - 停止: provisional/active → suspended、既 suspended は 400
  - 企業一覧: ステータスフィルタ、デフォルト provisional
- [ ] 通知送信のモックテスト: 対象企業の全ユーザーに通知が作成されることを検証
- [ ] E2E テスト（Playwright）: 管理画面ログイン → 仮登録企業一覧 → 審査 → 承認/差し戻しフロー

### Step 10: セルフレビュー
- [ ] lint / type-check 通過
- [ ] テスト全通過
- [ ] diff 通読（デバッグコード、ハードコード値、スコープクリープ確認）
- [ ] CSRF 対策確認: 管理者 API は POST のみ（GET は副作用なし）、Cookie は `SameSite=lax`（既存設定）で CSRF を防止
- [ ] XSS 対策確認: `rejection_reason` の表示は React の自動エスケープに依存（`dangerouslySetInnerHTML` を使わない）
- [ ] 承認後のアクセス制御反映テスト: 企業ステータスは JWT に含まれない（DB レベルで制御）ため、承認後は即時反映される。ユーザーの再ログインは不要
- [ ] codex-delegate code-reviewer 実行

## API 仕様詳細

### GET /api/admin/companies

| 項目 | 値 |
|------|---|
| Method | GET |
| Auth | プラットフォーム管理者のみ |
| Query | `status=provisional\|active\|suspended`（省略時 `provisional`）、`search=<企業名部分一致>`（任意） |
| Response 200 | `{ companies: AdminCompanyListItem[] }` |
| Response 401 | `{ error: "Unauthorized" }` |
| Response 403 | `{ error: "Platform admin required" }` |

### GET /api/admin/companies/[id]

| 項目 | 値 |
|------|---|
| Method | GET |
| Auth | プラットフォーム管理者のみ |
| Response 200 | `{ company: AdminCompanyDetail }` |
| Response 404 | `{ error: "Company not found" }` |

### POST /api/admin/companies/[id]/approve

| 項目 | 値 |
|------|---|
| Method | POST |
| Auth | プラットフォーム管理者のみ |
| Body | なし |
| Response 200 | `{ company: { id, name, status: "active" } }` |
| Response 400 | `{ error: "Company is not in provisional status" }` |
| Response 404 | `{ error: "Company not found" }` |

### POST /api/admin/companies/[id]/reject

| 項目 | 値 |
|------|---|
| Method | POST |
| Auth | プラットフォーム管理者のみ |
| Body | `{ reason: string }`（1〜1000 文字） |
| Response 200 | `{ company: { id, name, status: "provisional", rejectionReason } }` |
| Response 400 | `{ error: "Reason is required" }` / `{ error: "Company is not in provisional status" }` |
| Response 404 | `{ error: "Company not found" }` |

### POST /api/admin/companies/[id]/suspend

| 項目 | 値 |
|------|---|
| Method | POST |
| Auth | プラットフォーム管理者のみ |
| Body | なし |
| Response 200 | `{ company: { id, name, status: "suspended" } }` |
| Response 400 | `{ error: "Company is already suspended" }` |
| Response 404 | `{ error: "Company not found" }` |

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|-------|------|
| Task 24（管理者認証基盤）が未実装 | 高 | Step 1 で最低限の基盤を構築。Task 24 実装時にリファクタリング |
| Task 22/23（通知機能）が未実装 | 中 | 通知サービス関数を独立して作成。Task 22/23 実装時に統合 |
| 同時操作で承認/差し戻しが競合 | 低 | 楽観的ロック（`.eq('status', 'provisional')`）で検出、400 返却 |
| 承認後に企業情報が不完全 | 低 | 承認は運営判断であり、情報の完全性チェックは承認操作の前提条件としない |

**ロールバック手順:**
- DB マイグレーションの rollback（`supabase migration repair` + 手動 SQL）
- API Routes と UI ページの削除
- `middleware.ts` の変更を revert

## テスト計画

### ユニットテスト（Vitest）

| テストケース | 期待結果 |
|------------|---------|
| 未認証ユーザーが API を呼ぶ | 401 Unauthorized |
| 非管理者ユーザーが API を呼ぶ | 403 Platform admin required |
| 存在しない企業 ID で承認 | 404 Company not found |
| provisional 企業を承認 | 200, status → active, rejection_reason → null |
| active 企業を承認 | 400, not in provisional status |
| suspended 企業を承認 | 400, not in provisional status |
| provisional 企業を差し戻し（理由あり） | 200, rejection_reason 設定 |
| 差し戻しで理由が空 | 400, Reason is required |
| 差し戻しで理由が空白のみ（trim 後空） | 400, Reason is required |
| 差し戻しで理由が 1001 文字 | 400, Reason too long |
| provisional/active 企業を停止 | 200, status → suspended |
| suspended 企業を停止 | 400, already suspended |
| 承認時に全ユーザーへ通知作成 | notifications テーブルに全ユーザー分の INSERT |
| 差し戻し時に全ユーザーへ通知作成（理由含む） | notifications テーブルに理由入り通知 INSERT |
| 所属ユーザー 0 人の企業を承認 | 200, 通知 INSERT はスキップ（エラーにならない） |
| 企業詳細取得（存在する企業） | 200, 全カラムを含む AdminCompanyDetail |
| 企業詳細取得（存在しない企業） | 404, Company not found |
| 企業一覧で search パラメータ使用 | 企業名部分一致フィルタが動作 |
| 承認・差し戻しの同時操作（楽観的ロック） | 後発の操作が 400 を返す |

### E2E テスト（Playwright）

1. 管理者でログイン → 管理画面にアクセスできる
2. 非管理者でログイン → 管理画面にアクセスできない（リダイレクト）
3. 仮登録企業一覧が表示される
4. 企業を選択 → 審査画面で詳細が表示される
5. 承認ボタン → 確認ダイアログ → 承認 → ステータスが active に変更
6. 差し戻しボタン → 理由入力 → 差し戻し → 理由が表示される
7. 停止ボタン → 確認ダイアログ → 停止 → ステータスが suspended に変更

## 未決事項 / 判断待ち

1. **Task 24 の実装状態**: 管理者認証基盤が先に実装されるか、本タスクで同時に構築するか
2. **停止企業の復帰フロー**: `suspended` → `active` の操作は Req 15 に明記なし。将来タスクとするか、本タスクに含めるか
3. **差し戻し後の再申請フロー**: 企業が情報を修正した後、自動的に再審査キューに入るのか、手動で再申請するのか（現設計: ステータスは `provisional` のまま変わらないので、管理者が一覧で再確認する形）
4. **通知メッセージのテンプレート**: 承認/差し戻し時の通知タイトル・本文の具体的な文言（仮: 「企業承認のお知らせ」「企業情報の差し戻しについて」）
5. **ページネーション**: 初期は全件取得で対応。企業数が増加した場合にカーソルベースページネーションを導入するタイミング

## codex-delegate レビュー結果（plan-reviewer）

**Verdict: NEEDS WORK** → 指摘を反映して修正済み

修正内容:
1. **管理者初期付与手順を追加** → Step 1.5 として seed SQL と運用手順を明記
2. **企業詳細取得 API を追加** → Step 2.5 として `GET /api/admin/companies/[id]` を追加、審査画面のデータソースを明確化
3. **差し戻し・停止にも楽観的ロックを追加** → Step 4, 5 に `.eq('status', ...)` / `.neq('status', ...)` を追記
4. **企業名検索を追加** → Step 2 に `search` クエリパラメータ追加（Req 15.8 対応）
5. **エッジケース対応を追加**: 所属ユーザー 0 人、空白のみ reason、同時操作競合
6. **セキュリティ項目を追加**: CSRF（SameSite=lax + POST のみ）、XSS（React 自動エスケープ）、承認後アクセス制御反映（JWT にステータスなし → DB で即時反映）
7. **LINE 通知未実装時の振る舞いを明確化**: no-op + console.warn

## 実装レビュー

### 実装結果
- commit: 6464cb7 (2026-03-14)
- Task 24 の管理者認証基盤（admin_users テーブル + AdminJWT）を活用。Plan の `is_platform_admin` 方式から変更
- 通知: 既存の `createNotificationsForCompany` + `sendLineNotification` を活用
- テスト: 25 件全通過（TDD で実装）

### codex-delegate レビュー指摘と対応
- **DB エラーと 404 の区別**: 全エンドポイントで `error.message` の内容に応じて 404/500 を分岐（修正済み）
- **Update エラーの 500/400 分岐**: `updateError` → 500、`!updated` → 400 に分離（修正済み）
- **Status パラメータバリデーション**: list API で `provisional|active|suspended` 以外を 400 で拒否（修正済み）
- **LINE 通知 N+1**: `sendLineNotification` が個別にユーザー取得する設計。bulk 対応は将来の最適化タスク
- **0 ユーザー時のログ**: 既存 `service.ts` の挙動。本タスクのスコープ外

### 学び
- Supabase の `.single()` でエラーが返る場合、エラーメッセージの内容で「not found」と「DB障害」を区別する必要がある

## 実装 PR

- commit 6464cb7
