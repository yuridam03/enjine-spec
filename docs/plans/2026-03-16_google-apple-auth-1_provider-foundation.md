# サブタスク1: Auth Provider 基盤

**日付:** 2026-03-16
**親Plan:** [2026-03-16_google-apple-auth.md](./2026-03-16_google-apple-auth.md)
**タグ:** auth, database, migration, refactoring
**ステータス:** Draft

---

## 背景 / 目的

マルチプロバイダー認証の土台を構築する。
`user_auth_providers` テーブルの作成、既存LINEデータの移行、
`line_user_id` のnullable化、共通アカウント解決ロジックの実装、
LINE コールバックの新アーキテクチャへの移行を行う。

このサブタスクが完了すると、既存のLINEログインが新しいプロバイダーテーブル経由で動作し、
サブタスク2（Google）・3（Apple）のプロバイダー追加が容易になる。

## 非ゴール
- Google/Apple の実装（サブタスク2, 3）
- ログインUIの変更（サブタスク2で実施）
- アカウントリンクの統合テスト（サブタスク4）

## 前提条件
- 親Plan の設計方針（Auth Providers テーブル方式）に従う
- 既存のLINEログインフローが移行後も正常に動作すること（回帰防止）
- `jose` ライブラリの RS256/JWKS 対応を確認（サブタスク2, 3で使用）

---

## 実装ステップ

### Step 1: DBマイグレーション（auth_providers テーブル + データ移行）

`supabase/migrations/XXXXXX_create_user_auth_providers.sql`:

```sql
-- 1. user_auth_providers テーブル作成
CREATE TABLE user_auth_providers (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('uap')
    CHECK (id ~ '^uap_[A-Za-z0-9]{22}$'),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('line', 'google', 'apple')),
  provider_user_id TEXT NOT NULL,
  email TEXT,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider, provider_user_id)
);

CREATE INDEX idx_user_auth_providers_user_id ON user_auth_providers(user_id);
CREATE INDEX idx_user_auth_providers_email ON user_auth_providers(email) WHERE email IS NOT NULL;

CREATE TRIGGER set_user_auth_providers_updated_at
  BEFORE UPDATE ON user_auth_providers
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- 2. RLS: 認証操作はすべて admin client (service_role) 経由
ALTER TABLE user_auth_providers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_auth_providers_select" ON user_auth_providers
  FOR SELECT USING (user_id = public.requesting_user_id());

-- 3. 既存LINEユーザーのデータ移行
INSERT INTO user_auth_providers (user_id, provider, provider_user_id, display_name, avatar_url)
SELECT id, 'line', line_user_id, display_name, avatar_url
FROM users
WHERE line_user_id IS NOT NULL;

-- 4. users.line_user_id の NOT NULL 制約を除去
ALTER TABLE users ALTER COLUMN line_user_id DROP NOT NULL;

-- 5. users.email カラム追加
ALTER TABLE users ADD COLUMN email TEXT UNIQUE;
```

`supabase/seed.sql` 更新:
- 既存シードデータの `line_user_id` は維持（後方互換）
- `user_auth_providers` にLINEプロバイダーレコードを追加

**検証**: `npx supabase db reset` で適用確認。既存ユーザーデータが `user_auth_providers` にコピーされていること。

**コミットポイント**: `feat: create user_auth_providers table and migrate LINE data`

### Step 2: 型定義・ドメインモデル更新

`src/lib/auth/jwt.ts`:
- `JWTPayload.line_user_id` を `string | null` に変更
- `JWTPayload.auth_provider` を追加（`'line' | 'google' | 'apple'`）

`src/types/domain.ts`:
- `User.lineUserId` を `string | null` に変更
- `User.email` を追加（`string | null`）
- `AuthProviderType` 型と `UserAuthProvider` インターフェースを追加

`src/lib/users/helpers.ts`:
- `UserRow.line_user_id` を `string | null` に変更

型再生成:
```bash
npx supabase gen types typescript --local > src/types/database.ts
```

**検証**: `npm run type-check` パス。

### Step 3: fetchWithRetry の共通化

`src/lib/auth/line.ts` 内の `fetchWithRetry` を `src/lib/auth/fetch-retry.ts` に分離。
`line.ts` からは `fetch-retry.ts` を import して re-export。

```typescript
// src/lib/auth/fetch-retry.ts
export async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries: number = 3,
  baseDelayMs: number = 1000,
): Promise<Response>
```

`src/lib/auth/line.ts`:
```typescript
// 後方互換のため re-export
export { fetchWithRetry } from './fetch-retry'
```

**検証**: 既存の LINE テストが全通過。

**コミットポイント**: `refactor: extract fetchWithRetry into shared module`

### Step 4: アカウント解決ロジック実装

`src/lib/auth/account-resolver.ts`:

```typescript
interface OAuthUserInfo {
  provider: 'line' | 'google' | 'apple'
  providerUserId: string
  email: string | null
  emailVerified: boolean
  displayName: string
  avatarUrl: string | null
}

interface ResolvedAccount {
  user: { id: string; company_id: string | null; line_user_id: string | null; role: string; phone_verified: boolean; phone_verified_at: string | null; email: string | null }
  isNewUser: boolean
  linkedNewProvider: boolean
}

export async function resolveOAuthAccount(
  supabase: SupabaseClient,
  userInfo: OAuthUserInfo,
): Promise<ResolvedAccount>
```

解決順序:
1. `user_auth_providers` で `(provider, provider_user_id)` 一致 → 既存ユーザーログイン（プロフィール更新）
2. `user_auth_providers` で `email` 一致（emailVerified=trueの場合のみ） → 自動リンク
3. `users` で `email` 一致 → 自動リンク
4. 新規ユーザー作成 + auth_provider レコード作成

新規ユーザー作成時:
- `line_user_id`: provider=line → provider_user_id、それ以外 → NULL
- `phone_verified`: false
- `role`: 'member'
- `email`: 提供された場合は設定
- `display_name`, `avatar_url`: プロバイダーから取得

**検証**: 単体テスト（各解決パス）。

### Step 5: LINE コールバックの移行 + JWT再発行箇所の更新

`src/app/api/auth/line/callback/route.ts`:
- `supabase.rpc('upsert_line_user', ...)` → `resolveOAuthAccount(supabase, { provider: 'line', ... })` に変更
- JWT発行時に `auth_provider: 'line'` を追加

**JWT再発行5箇所に `auth_provider` を追加:**
1. `src/app/api/auth/line/callback/route.ts` — `auth_provider: 'line'`
2. `src/app/api/auth/sms/verify/route.ts` — `auth_provider: user.auth_provider`（JWT から継承）
3. `src/app/api/auth/phone/change/route.ts` — `auth_provider: user.auth_provider`
4. `src/app/api/companies/route.ts` — `auth_provider: user.auth_provider`
5. `src/app/api/companies/join/route.ts` — `auth_provider: user.auth_provider`

**重要**: `upsert_line_user` RPC 関数は残す（ロールバック用）。

**検証**:
- 既存のLINEログイン統合テストが全通過
- 新規ユーザー: `users` + `user_auth_providers` の両方にレコード作成
- 既存ユーザー: `user_auth_providers` 経由でユーザー取得、プロフィール更新

**コミットポイント**: `feat: migrate LINE callback to auth provider architecture`

### Step 6: nullable対応 + 最終検証

`line_user_id` が null でも安全に動作するよう既存コードを修正:

- `src/lib/notifications/line-messaging.ts` — 既にnullチェックあり（変更不要の可能性高いが確認）
- `src/middleware.ts` — JWT の `line_user_id` を直接参照していない（変更不要）

```bash
npm run lint && npm run type-check && npm test && npm run build
```

**コミットポイント**: `fix: handle nullable line_user_id across codebase`

---

## テスト計画

### 単体テスト
- account-resolver: 4つの解決パス（既存プロバイダー一致、メール一致リンク、users.email一致リンク、新規作成）
- account-resolver: emailVerified=false でメール一致リンクをしないこと
- fetchWithRetry: 既存テストの移行

### 統合テスト
- LINE コールバック: 新規ユーザー作成（users + user_auth_providers 両方にレコード）
- LINE コールバック: 既存ユーザーログイン（auth_providers 経由）
- LINE コールバック: JWT に `auth_provider: 'line'` が含まれること

### 回帰テスト
- 既存の LINE ログインが正常に動作すること（最重要）
- SMS認証フローに影響がないこと
- ミドルウェアのルート保護が正常に動作すること

---

## リスク

| リスク | 軽減策 |
|--------|--------|
| データ移行の失敗（既存LINEデータ） | トランザクション内で実行。`db reset` でテスト環境で事前検証 |
| line_user_id nullable化で既存のLINE通知が壊れる | grep で全参照箇所を確認し、null ガードを追加 |
| account-resolver のバグでユーザーが誤マージ | email_verified チェック、ユニーク制約、テストカバレッジ |
| JWT payload 変更で既存セッションが壊れる | `auth_provider` は新フィールド。既存JWT にはないが `verifyJWT` で undefined として処理される（エラーにはならない） |
