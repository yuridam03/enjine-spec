# Task 24: 運営管理ダッシュボード基盤

**日付**: 2026-03-13
**Requirements**: 15（運営管理機能）
**タグ**: admin, dashboard, auth, foundation

---

## 背景 / 目的

Requirement 15 では、運営スタッフがプラットフォームの品質・安全性を維持するための管理画面が必要と定義されている。Task 24 はその**基盤**のみをカバーする：管理者認証（AC 1）と管理画面レイアウト・ナビゲーション。企業承認・案件審査・求人審査の実機能は Tasks 25, 26, 33 で実装する。

design.md のアーキテクチャ図は `Admin[運営管理者] → AdminDash[管理ダッシュボード] → AdminService[運営管理サービス]` をユーザーフローとは別の入口として示しているが、**admin_users テーブルや管理者認証の詳細は未定義**。この隙間を Task 24 で埋める。

## 非ゴール（今回やらないこと）

- 企業承認・差し戻し機能（Task 25）
- 案件審査・承認機能（Task 26）
- 求人審査機能（Task 33）
- ダッシュボード統計の実データ表示（プレースホルダーのみ）
- 管理者ユーザーCRUD（招待・削除）— 将来タスク
- 管理操作の監査ログ — 将来タスク
- 管理者向け多要素認証 — 将来タスク
- 管理画面の多言語化

## 関連する過去 plan

- `2026-03-12_line-login.md` — JWT認証パターン確立（jose, HS256, httpOnlyクッキー, ミドルウェア）
- `2026-03-12_phase1-foundation.md` — Supabase admin client（service_role, RLSバイパス）, DBスキーマパターン

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- design.md は AdminDash を main Next.js App とは別コンポーネントとして描画（同一DB接続）
- admin_users テーブルは design.md 未定義 → ドキュメントの隙間として追加が必要
- 全管理DB操作は `createAdminClient()` 使用（service_role, RLSバイパス）
- Pure Tailwind CSS 4（コンポーネントライブラリ不使用）
- `bcryptjs`（純JS実装）でパスワードハッシュ化

---

## 設計方針

### 方針 1: 管理者認証方式

**採用: 独立 `admin_users` テーブル + メール/パスワード認証（bcryptjs）**

根拠:
- 管理者は運営スタッフであり、LINE認証の建設企業ユーザーとは別の存在
- design.md が AdminDash を別エントリーポイントとして描画しており、認証分離を支持
- 環境変数クレデンシャルは脆弱（マルチ管理者非対応、パスワードローテーション不可）
- users テーブル拡張は line_user_id が NOT NULL のため管理者アカウントをLINEに紐付けてしまう

**見送った案:**
- (a) 環境変数クレデンシャル — 監査証跡なし、共有クレデンシャル
- (b) users テーブルにプラットフォームロール追加 — line_user_id 必須のため管理者に不適合
- (c) Supabase Auth を管理者のみに使用 — プロジェクトはカスタム認証（LINE + JWT）で統一

### 方針 2: 管理者セッション管理

**採用: 独立JWTクッキー（`enjine_admin_session`）+ 独立シークレット**

根拠:
- ユーザーセッション（`enjine_session`）との衝突回避
- 同一ブラウザでユーザーと管理者の同時ログイン可能
- 独立シークレット（`ADMIN_JWT_SECRET`）で多層防御
- 短い有効期限（24時間 vs ユーザー7日間）

### 方針 3: 管理者JWTペイロード

```typescript
interface AdminJWTPayload {
  admin_id: string       // admin_users.id
  email: string          // admin_users.email
  admin_role: 'super_admin' | 'operator'
  iat: number
  exp: number
}
```

`admin_role` は将来の権限分離に備える（super_admin: 管理者CRUD可能、operator: 日常審査業務）。Task 24 では両ロールとも同一アクセス。

### 方針 4: ルート構造

管理画面: `/admin/*`
- `/admin/login` — ログイン画面（公開）
- `/admin` — ダッシュボードホーム（要認証）
- 将来: `/admin/companies`, `/admin/projects`, `/admin/job-postings`

API: `/api/admin/*`
- `POST /api/admin/auth/login` — ログイン
- `POST /api/admin/auth/logout` — ログアウト
- `GET /api/admin/auth/me` — 現在の管理者情報

### 方針 5: ミドルウェア統合

既存 `src/middleware.ts` を拡張。管理ルートは `enjine_admin_session` クッキーで検証。`/admin/login` は公開、他の `/admin/*` は管理者JWT必須。管理ルートチェックは既存ユーザールートロジックの前に配置。

### 方針 6: パスワードハッシュライブラリ

**採用: `bcryptjs`**（純JavaScript実装）
- `bcrypt`（ネイティブ）は Edge/サーバーレス環境でビルド問題あり
- 管理者ログインは低ボリューム、~100msのハッシュ時間は許容範囲

---

## データベーススキーマ: `admin_users` テーブル

```sql
CREATE TABLE admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator'
    CHECK (role IN ('super_admin', 'operator')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- email 正規化: アプリ側で INSERT/SELECT 時に lower() を適用する
-- DB側でも一意インデックスで lower(email) を使用し、大文字小文字の重複を防止

-- RLS: 有効化するがポリシーなし（service_role アクセスのみ）
-- referrals, sms_verification_codes と同じパターン
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;

-- updated_at トリガー（既存関数を再利用）
CREATE TRIGGER set_admin_users_updated_at
  BEFORE UPDATE ON admin_users
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ログイン検索用インデックス（lower で正規化）
CREATE UNIQUE INDEX idx_admin_users_email_lower ON admin_users(lower(email));
```

---

## 影響範囲

- **新規テーブル**: admin_users（既存テーブルへの影響なし）
- **ミドルウェア**: /admin ルート処理追加（既存ユーザールートロジックは変更なし）
- **依存関係**: bcryptjs 追加（既存依存関係への影響なし）
- **環境変数**: ADMIN_JWT_SECRET 追加
- **既存機能への影響**: なし（全て /admin 名前空間内で完結）

---

## 実装ステップ

### Step 1: DB マイグレーション — `admin_users` テーブル
**ファイル**: `supabase/migrations/20260313000000_create_admin_users.sql`
- 上記スキーマの作成（`role` CHECK制約 + `lower(email)` ユニークインデックス含む）
- RLS有効化（ポリシーなし = service_role のみアクセス）
- updated_at トリガー
- **検証**: `supabase db reset` 成功

### Step 2: `bcryptjs` 依存追加
```bash
npm install bcryptjs
npm install -D @types/bcryptjs
```

### Step 3: 管理者JWT モジュール
**ファイル**: `src/lib/auth/admin-jwt.ts`
- `AdminJWTPayload` インターフェース
- `ADMIN_JWT_COOKIE_NAME = 'enjine_admin_session'`
- `ADMIN_JWT_MAX_AGE = 60 * 60 * 24`（24時間）
- `signAdminJWT()`, `verifyAdminJWT()`
- `adminCookieOptions`（**path='/'** — `/api/admin/*` APIルートにもクッキーが送信されるよう `path='/'` を使用。クッキー名 `enjine_admin_session` で十分な名前空間分離を確保）
- **パターン**: `src/lib/auth/jwt.ts` を踏襲

### Step 4: 管理者セッションヘルパー
**ファイル**: `src/lib/auth/admin-session.ts`
- `getCurrentAdmin(): Promise<AdminJWTPayload | null>`
- `requireAdmin(): Promise<AdminJWTPayload>`
- **パターン**: `src/lib/auth/session.ts` を踏襲

### Step 5: 管理者ログインAPI
**ファイル**: `src/app/api/admin/auth/login/route.ts`
- POST: email を `toLowerCase()` で正規化 → password バリデーション → **`createAdminClient()`** で DB問い合わせ（`lower(email)` で検索） → is_active 確認 → `bcryptjs.compare()` → JWT発行 → cookie設定（path='/'）
- **重要**: DB操作は必ず `createAdminClient()`（service_role）を使用。通常クライアントはRLSでブロックされる
- 失敗時は汎用メッセージ「認証情報が正しくありません」（列挙攻撃防止）
- last_login_at 更新（`createAdminClient()` 使用）
- レート制限: 既存 `checkRateLimit` 再利用（`src/lib/auth/rate-limit.ts`）

### Step 6: 管理者ログアウトAPI
**ファイル**: `src/app/api/admin/auth/logout/route.ts`
- POST: `enjine_admin_session` クッキー削除（maxAge=0, path='/'）
- **パターン**: `src/app/api/auth/logout/route.ts` を踏襲

### Step 7: 管理者情報取得API
**ファイル**: `src/app/api/admin/auth/me/route.ts`
- GET: 管理者JWT検証 → 管理者情報返却 or 401
- レイアウトの認証状態確認に使用

### Step 8: ミドルウェア更新
**ファイル**: `src/middleware.ts`（既存修正）
- `/admin/login`: 管理者クッキーがあれば `/admin` へリダイレクト、なければ通過
- `/admin/*`: `enjine_admin_session` 検証、無効なら `/admin/login` へリダイレクト、有効なら `x-admin-id`, `x-admin-email` ヘッダー注入
- `/api/admin/auth/`: 公開APIとして通過許可
- 既存ユーザールートロジックは一切変更なし

### Step 9: 管理者ログイン画面
**ファイル**: `src/app/admin/login/page.tsx`, `src/app/admin/login/layout.tsx`
- 中央配置カードレイアウト
- ロゴ/タイトル「建設円陣 管理画面」
- メール入力、パスワード入力（表示/非表示トグル）
- 「ログイン」ボタン、エラー表示
- `login/layout.tsx`: サイドバーなしの最小レイアウト

### Step 10: 管理画面レイアウト（サイドバー + ヘッダー）
**ファイル**: `src/app/admin/layout.tsx`, `src/components/admin/AdminSidebar.tsx`, `src/components/admin/AdminHeader.tsx`

サイドバー仕様:
- 固定左サイドバー（w-64, 全高）
- タイトル「建設円陣」+「管理画面」サブタイトル
- ナビゲーション:
  - ダッシュボード — `/admin`（Task 24 でアクティブ）
  - 企業管理 — `/admin/companies`（プレースホルダー, Task 25）
  - 案件管理 — `/admin/projects`（プレースホルダー, Task 26）
  - 求人管理 — `/admin/job-postings`（プレースホルダー, Task 33）
- `usePathname()` でアクティブルートハイライト
- 管理者名・メール表示（下部）
- ログアウトボタン（下部）

ヘッダー仕様:
- ページタイトル（現在ルートに基づく動的表示）
- 管理者名（右側）

### Step 11: ダッシュボードホーム画面
**ファイル**: `src/app/admin/page.tsx`
- Server Component
- ウェルカムメッセージ
- プレースホルダー統計カード（`createAdminClient()` で実データ取得）:
  - 仮登録企業数（`companies` where status='provisional'）
  - 審査中案件数（`projects` where status='under_review'）
  - 審査中求人数（`job_postings` where status='under_review'）
  - 登録企業総数（`companies` where status='active'）
- 各カードは管理ページへリンク

### Step 12: 本番初期管理者作成CLIスクリプト
**ファイル**: `scripts/create-admin.ts`
- コマンドライン引数でメール・パスワード・表示名を受け取る
- `bcryptjs.hashSync(password, 12)` でハッシュ生成
- `createAdminClient()` で admin_users に INSERT
- 使用方法: `npx tsx scripts/create-admin.ts --email admin@example.com --password <password> --name "管理者"`
- **本番デプロイ時に1回実行して初期管理者を作成する**

### Step 13: シードデータ（開発用のみ）
**ファイル**: `supabase/seed.sql`（既存に追記）
- **注意**: seed.sql は開発環境（`supabase db reset`）でのみ適用される。本番では Step 12 の CLI スクリプトを使用する
- CI/CD パイプラインで seed.sql が本番に適用されないよう注意
```sql
-- 開発用管理者（本番では使用しないこと）
INSERT INTO admin_users (id, email, password_hash, display_name, role)
VALUES (
  'ad000001-ad00-ad00-ad00-ad0000000001',
  'admin@enjine.local',
  '<bcryptjs hash of admin123456>',
  '管理者テスト',
  'super_admin'
);
```
bcryptjs ハッシュは実装時に生成: `node -e "const b = require('bcryptjs'); console.log(b.hashSync('admin123456', 12))"`

### Step 14: 環境変数更新
**ファイル**: `.env.example`
- `ADMIN_JWT_SECRET` 追加

### Step 15: TypeScript型再生成
```bash
npm run db:generate-types
```
`src/types/database.ts` に admin_users テーブル型定義が追加される。

---

## ファイル一覧

### 新規ファイル（13ファイル）

| ファイル | 目的 |
|---------|------|
| `supabase/migrations/20260313000000_create_admin_users.sql` | admin_usersテーブル, RLS, トリガー, CHECK制約, lower(email)インデックス |
| `src/lib/auth/admin-jwt.ts` | 管理者JWT sign/verify, クッキー定数 |
| `src/lib/auth/admin-session.ts` | 管理者セッションヘルパー |
| `src/app/api/admin/auth/login/route.ts` | 管理者ログインAPI |
| `src/app/api/admin/auth/logout/route.ts` | 管理者ログアウトAPI |
| `src/app/api/admin/auth/me/route.ts` | 管理者情報取得API |
| `src/app/admin/login/page.tsx` | ログイン画面 |
| `src/app/admin/login/layout.tsx` | ログイン用最小レイアウト |
| `src/app/admin/layout.tsx` | 管理画面レイアウト（サイドバー付き） |
| `src/app/admin/page.tsx` | ダッシュボードホーム |
| `src/components/admin/AdminSidebar.tsx` | サイドバーナビゲーション |
| `src/components/admin/AdminHeader.tsx` | ヘッダーバー |
| `scripts/create-admin.ts` | 本番初期管理者作成CLIスクリプト |

### 修正ファイル（4ファイル）

| ファイル | 変更内容 |
|---------|---------|
| `src/middleware.ts` | 管理ルート処理追加 |
| `package.json` | bcryptjs + @types/bcryptjs 追加 |
| `.env.example` | ADMIN_JWT_SECRET 追加 |
| `supabase/seed.sql` | デフォルト管理者シードデータ追記 |

### テストファイル（新規）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/auth/admin-jwt.test.ts` | 管理者JWT sign/verify テスト |
| `src/__tests__/unit/auth/admin-session.test.ts` | 管理者セッションヘルパーテスト |
| `src/__tests__/integration/admin/auth-login.test.ts` | 管理者ログインAPI統合テスト |

---

## リスクとロールバック

| リスク | 確率 | 影響 | 軽減策 |
|--------|------|------|--------|
| admin_users が design.md 未定義 | 中 | 低 | AdminService/AdminDash は定義済み、テーブルはそのインフラ。ドキュメント隙間。 |
| bcryptjs のサーバーレスコールドスタート | 低 | 低 | 管理者ログインは低ボリューム。~100msは許容範囲。 |
| ミドルウェア複雑化 | 中 | 中 | 管理ルートチェックを明確に分離したコードブロックで配置。 |
| is_active=false 後の JWT 有効期限（最大24時間） | 低 | 中 | MVPでは許容。将来的に DB チェック追加 or TTL 短縮で対策可能。 |
| seed.sql が本番に混入 | 低 | 高 | seed.sql にコメントで開発用明記。本番では CLIスクリプト使用。CI/CD で seed 適用しない。 |

**ロールバック手順**:
- DB: `DROP TABLE IF EXISTS admin_users CASCADE;`
- コード: /admin 名前空間の新規ファイル削除で既存機能に影響なし
- ミドルウェア: 管理ルートブロック削除で元の動作に復元
- パッケージ: `npm uninstall bcryptjs`

---

## テスト計画

### ユニットテスト
- `signAdminJWT` が有効なトークンを生成する
- `verifyAdminJWT` が期限切れトークンを拒否する
- `verifyAdminJWT` が改ざんトークンを拒否する
- `verifyAdminJWT` がユーザーJWT（別シークレット）を拒否する
- `getCurrentAdmin` がクッキーなしで null を返す
- `getCurrentAdmin` が有効クッキーで AdminJWTPayload を返す
- `requireAdmin` が未認証時にエラーを投げる

### 統合テスト
- POST `/api/admin/auth/login` 正常: 200, クッキー設定, 管理者情報返却
- POST `/api/admin/auth/login` パスワード誤り: 401, 汎用エラー
- POST `/api/admin/auth/login` 未知メール: 401, 同じ汎用エラー（列挙防止）
- POST `/api/admin/auth/login` 無効管理者: 401
- POST `/api/admin/auth/login` レート制限: 429
- POST `/api/admin/auth/logout`: クッキー削除
- GET `/api/admin/auth/me` 有効セッション: 管理者情報
- GET `/api/admin/auth/me` 無セッション: 401

### 手動検証
1. `/admin` にセッションなしでアクセス → `/admin/login` へリダイレクト
2. シード認証情報でログイン → `/admin` へリダイレクト
3. ダッシュボードにプレースホルダー統計カード表示
4. サイドバーナビゲーション動作（リンク存在、アクティブ状態ハイライト）
5. ログアウト → `/admin/login` へリダイレクト
6. ユーザーセッション（`enjine_session`）が管理者ログイン/ログアウトに影響されない
7. 管理者ログイン済みで `/admin/login` にアクセス → `/admin` へリダイレクト

---

## 未決事項

1. **パスワードリセットフロー**: Task 24 スコープ外。当面は手動DBリセットで対応。
2. **セッション無効化**: 管理者 `is_active=false` 設定後も JWT 有効期限（24時間）まで有効。MVPでは許容。将来的に DB チェック追加 or TTL 短縮で対策。
3. **design.md 更新**: admin_users テーブル追加についてユーザー承認が必要。

## codex-delegate レビュー対応（2026-03-13）

| 指摘 | 対応 |
|------|------|
| email 正規化と UNIQUE(lower(email)) 未記載 | DB スキーマに lower(email) ユニークインデックス追加。アプリ側で toLowerCase() 正規化を Step 5 に明記 |
| role CHECK 制約未記載 | DB スキーマに `CHECK (role IN ('super_admin', 'operator'))` 追加 |
| cookie path='/admin' で /api/admin/* にクッキー未送信 | path='/' に変更。クッキー名で名前空間分離 |
| ログインAPIで createAdminClient() 明記なし | Step 5 に明示的に記載 |
| 本番初期管理者作成手順が未決事項のまま | Step 12 として CLIスクリプト `scripts/create-admin.ts` を追加 |
| seed 本番混入リスク | Step 13 にコメント・注意書き追加。リスク表にも追記 |

---

## 実装PR
<!-- 実装完了後に記載 -->
