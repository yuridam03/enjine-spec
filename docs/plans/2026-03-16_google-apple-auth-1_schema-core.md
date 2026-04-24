# サブタスク1: DBスキーマ変更 + Auth Core 更新

**親Plan:** [docs/plans/2026-03-16_google-apple-auth.md](./2026-03-16_google-apple-auth.md)
**日付:** 2026-03-16
**タグ:** auth, schema, migration, jwt, multi-provider
**依存:** なし（最初に実行）

---

> [!WARNING]
> この Plan は旧案。親Plan は `user_auth_providers` 方式へ更新済みのため、実装着手には [2026-03-16_google-apple-auth-1_provider-foundation.md](./2026-03-16_google-apple-auth-1_provider-foundation.md) を使うこと。

## 背景

Google OAuth・Apple ID認証追加の基盤として、DBスキーマの変更、JWT型定義の更新、ミドルウェアの調整、既存LINEコールバックの修正を行う。後続サブタスク（2, 3, 4）はこのサブタスク完了を前提とする。

## 前提条件

- 親Planの設計方針（直接カラム追加方式）に従う
- 既存の `upsert_line_user` RPC は変更しない
- 既存LINEログインフローは壊さない

---

## 実装ステップ

### Step 1: DBマイグレーション — カラム追加

`supabase/migrations/20260316200000_add_social_auth_columns.sql`:

```sql
-- Google/Apple認証のためのカラム追加
ALTER TABLE users ALTER COLUMN line_user_id DROP NOT NULL;
ALTER TABLE users ADD COLUMN google_id TEXT UNIQUE;
ALTER TABLE users ADD COLUMN apple_id TEXT UNIQUE;
ALTER TABLE users ADD COLUMN email TEXT;

CREATE INDEX idx_users_google_id ON users(google_id);
CREATE INDEX idx_users_apple_id ON users(apple_id);
CREATE INDEX idx_users_email ON users(email);

-- email の正規化: 大小文字の違いによる重複を防止
-- email は nullable（Google/Appleでのみ設定）のため WHERE email IS NOT NULL
CREATE UNIQUE INDEX idx_users_email_lower ON users (lower(email)) WHERE email IS NOT NULL;

-- CHECK制約: 少なくとも1つのプロバイダIDが必要
ALTER TABLE users ADD CONSTRAINT users_has_auth_provider
  CHECK (line_user_id IS NOT NULL OR google_id IS NOT NULL OR apple_id IS NOT NULL);
```

**検証**:
- `supabase db reset` で適用確認
- `SELECT count(*) FROM users WHERE line_user_id IS NULL` が 0 であること（既存ユーザーはすべて LINE ID を持つ）
- CHECK 制約が既存データで違反しないこと
- `lower(email)` ユニークインデックスが正常に作成されること

**コミットポイント**: `feat: add google_id, apple_id, email columns to users table`

### Step 2: RPC関数 — upsert_social_user

`supabase/migrations/20260316200001_create_upsert_social_user.sql`:

```sql
CREATE OR REPLACE FUNCTION public.upsert_social_user(
  p_provider TEXT,           -- 'google' | 'apple'
  p_provider_user_id TEXT,   -- Google sub or Apple sub
  p_email TEXT DEFAULT NULL,
  p_display_name TEXT DEFAULT NULL,
  p_avatar_url TEXT DEFAULT NULL
)
RETURNS SETOF users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_column_name TEXT;
BEGIN
  -- プロバイダに応じたカラム名を決定
  IF p_provider = 'google' THEN
    v_column_name := 'google_id';
  ELSIF p_provider = 'apple' THEN
    v_column_name := 'apple_id';
  ELSE
    RAISE EXCEPTION 'Invalid provider: %', p_provider;
  END IF;

  -- 1. プロバイダIDで既存ユーザーを検索
  EXECUTE format(
    'SELECT * FROM users WHERE %I = $1', v_column_name
  ) INTO v_user USING p_provider_user_id;

  IF v_user.id IS NOT NULL THEN
    -- 既存ユーザー: display_name, avatar_url を更新
    UPDATE users SET
      display_name = COALESCE(p_display_name, users.display_name),
      avatar_url = COALESCE(p_avatar_url, users.avatar_url),
      updated_at = NOW()
    WHERE id = v_user.id;
    RETURN QUERY SELECT * FROM users WHERE id = v_user.id;
    RETURN;
  END IF;

  -- 2. メールで既存ユーザーを検索（アカウント紐付け）
  -- ※ email_verified の担保は呼び出し側（コールバックAPI）で行う。
  --   RPC には verified 済みの email のみを渡す（未検証なら p_email=NULL）
  -- ※ email 比較は lower() で正規化（大小文字の違いによる不一致を防止）
  IF p_email IS NOT NULL THEN
    SELECT * INTO v_user FROM users WHERE lower(users.email) = lower(p_email);
    IF v_user.id IS NOT NULL THEN
      -- 既存ユーザーにプロバイダIDを紐付け
      EXECUTE format(
        'UPDATE users SET %I = $1, updated_at = NOW() WHERE id = $2', v_column_name
      ) USING p_provider_user_id, v_user.id;
      RETURN QUERY SELECT * FROM users WHERE id = v_user.id;
      RETURN;
    END IF;
  END IF;

  -- 3. 新規ユーザー作成
  EXECUTE format(
    'INSERT INTO users (%I, email, display_name, avatar_url, phone_verified, role)
     VALUES ($1, $2, $3, $4, false, ''member'')
     RETURNING *', v_column_name
  ) INTO v_user USING p_provider_user_id, p_email,
    COALESCE(p_display_name, 'ユーザー'), p_avatar_url;

  RETURN QUERY SELECT * FROM users WHERE id = v_user.id;
END;
$$;
```

**検証**: テストデータで新規作成・既存紐付け・既存ログインの3パターンを確認。

**権限設定**: 既存 `upsert_line_user` と同様に GRANT EXECUTE を設定:
```sql
-- anon/authenticated ロールへの実行権限付与（SECURITY DEFINER なので内部は full access）
GRANT EXECUTE ON FUNCTION public.upsert_social_user TO anon, authenticated;
```

**コミットポイント**: `feat: add upsert_social_user RPC for Google/Apple auth`

### Step 3: JWT型定義更新

`src/lib/auth/jwt.ts` の変更:

```typescript
export interface JWTPayload {
  user_id: string
  company_id: string | null
  auth_provider: 'line' | 'google' | 'apple'  // 新規追加
  line_user_id: string | null  // NOT NULL → nullable
  role: 'admin' | 'member'
  phone_verified: boolean
  phone_verified_at: number | null
  iat: number
  exp: number
}
```

`verifyJWT` にフォールバック追加:
```typescript
// 後方互換: 既存JWTに auth_provider がない場合は 'line' とみなす
if (!payload.auth_provider) {
  payload.auth_provider = 'line'
}
```

**コミットポイント**: Step 4 と合わせてコミット

### Step 4: ドメイン型更新

`src/types/domain.ts` の `User` インターフェース更新:
```typescript
export interface User {
  // ... 既存フィールド
  lineUserId: string | null  // NOT NULL → nullable
  googleId: string | null     // 新規
  appleId: string | null      // 新規
  email: string | null        // 新規
  // ...
}
```

`database.ts` の自動生成更新: `supabase gen types typescript`

**コミットポイント**: `feat: update JWT payload and domain types for multi-provider auth`

### Step 5: LINEコールバック修正

`src/app/api/auth/line/callback/route.ts`:
- JWT発行時に `auth_provider: 'line'` を追加

```typescript
const token = await signJWT({
  user_id: userData.id,
  company_id: userData.company_id,
  auth_provider: 'line',  // 追加
  line_user_id: userData.line_user_id,
  role: userData.role as 'admin' | 'member',
  phone_verified: userData.phone_verified,
  phone_verified_at: userData.phone_verified_at
    ? new Date(userData.phone_verified_at).getTime()
    : null,
})
```

SMS認証・電話番号変更のJWT再発行箇所も同様に `auth_provider` を追加:
- `src/app/api/auth/sms/verify/route.ts`
- `src/app/api/auth/phone/change/route.ts`

**網羅確認**: `rg "signJWT"` で全呼び出し箇所を洗い出し、`auth_provider` が付与されていることを確認する。

**コミットポイント**: `feat: add auth_provider to LINE callback JWT and SMS/phone JWT reissue`

### Step 6: ミドルウェア更新

`src/middleware.ts` の `isPublicRoute` に追加:

```typescript
if (
  pathname.startsWith('/api/auth/google/') ||
  pathname.startsWith('/api/auth/apple/')
) return true
```

**コミットポイント**: Step 5 と合わせてコミット

---

### Step 7: テスト・フィクスチャ更新

`line_user_id` の nullable 化により、既存テストのフィクスチャ・モックデータで `line_user_id` が必須になっている箇所を修正:
- `rg "line_user_id" src/__tests__` で全テストファイルの参照箇所を確認
- `lineUserId` が `string` 型（non-nullable）前提のテストデータを `string | null` に対応
- `auth_provider` を含む JWT モックデータの更新

**コミットポイント**: Step 6 と合わせてコミット

---

## 検証

- `supabase db reset` でマイグレーション適用確認
- 既存テスト全通過（`npm test`）
- 既存LINEログインフローの動作確認（手動 or 統合テスト）
- 型チェック通過（`npm run type-check`）

## 推定変更ファイル数

新規: 2（マイグレーション×2）
変更: 7（jwt.ts, domain.ts, database.ts, line/callback, sms/verify, phone/change, middleware.ts）+ テストフィクスチャ更新
合計: 9ファイル → サブタスク上限内

---

## codex-delegate レビュー結果（2026-03-16）

**Verdict**: NEEDS WORK → 修正済み

修正対応:
- `email` カラムに `lower(email)` ユニークインデックス追加（大小文字重複防止）
- Step 1 検証手順を具体化（既存データの NULL チェック、CHECK 制約適用確認）
- RPC `upsert_social_user` の GRANT EXECUTE 権限設定を追加
- `email_verified` 担保の責任分担を明記（呼び出し側で保証、RPC は verified 済みのみ受領）
- メール検索を `lower()` で正規化
- `signJWT` 全呼び出し箇所の網羅確認ステップを追加
- テスト/フィクスチャ更新ステップ（Step 7）を追加
