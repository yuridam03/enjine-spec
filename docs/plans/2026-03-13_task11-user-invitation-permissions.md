# Task 11: ユーザー招待・権限管理実装 Plan

**日付:** 2026-03-13
**タグ:** company, invitation, permissions, role, member-management
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

企業内のユーザー管理機能を実装する。管理者が招待コードを共有して新しいユーザーを企業に追加し、メンバーの権限変更・除外を行えるようにする。

本 Plan は task.md のタスク 11（ユーザー招待・権限管理実装）をカバーし、以下の機能を提供する：

1. 招待コード/リンク生成 API
2. 招待コードによる企業参加処理
3. 権限変更 API（admin / member）
4. ユーザー除外 API
5. 所属ユーザー一覧画面

## 非ゴール（今回やらないこと）

- 紹介機能（紹介コード付き URL の LINE 共有・紹介実績カウント・バッジ付与 — タスク 31）
- 企業管理画面のフル UI（ロゴ・写真・強み等の編集 — タスク 9）
- 運営による企業承認フロー（タスク 25）
- ユーザープロフィール詳細編集（タスク 12）
- 招待コードの有効期限管理（requirements に明示なし。シンプルに永続コードとする）
- 招待メール/LINE 送信機能（requirements 2.5 は「招待リンクまたはコードを発行」のみ。送信手段は管理者に委ねる）

## 関連する過去 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - 企業作成 API（POST /api/companies）実装済み前提
  - 紹介コード（referral_code）自動生成ロジック実装済み
  - `companyRowToResponse()` / `companyRowToPublicResponse()` ヘルパー
  - `createAdminClient()` + RPC パターン確立済み
  - JWT 再発行パターン確立済み（企業作成後の company_id 反映）
- [2026-03-13_task7-initial-registration-flow.md](./2026-03-13_task7-initial-registration-flow.md)
  - `POST /api/companies/join` の API コントラクト定義済み
  - `InviteCodeForm` コンポーネントが本 API を呼び出す前提
  - JWT 更新 + `router.refresh()` パターン
- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ・RLS ポリシー設定済み
  - users テーブルに company_id, role フィールド存在
  - companies テーブルに referral_code フィールド存在
  - RLS: users_update ポリシーが company_id/role 変更を禁止（service_role 必須）
- [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - JWT セッション管理・ミドルウェア実装済み

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- タスク 8（企業 CRUD API）が実装済みであること（referral_code 生成、企業作成フロー）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス）
  - 理由: users テーブルの company_id / role 変更は RLS の WITH CHECK で禁止されているため
- API Routes は `getCurrentUser()` で JWT 認証（Task 8 と同じパターン）
- **admin 操作の権限チェックは JWT だけでなく DB から最新の role/company_id を再取得する**（codex レビュー指摘: 降格/除外後の旧 JWT で admin 操作できる脆弱性の防止）
- JWT 再発行: 企業参加時に company_id と role が変わるため、新しい JWT を cookie に設定
- 仮登録企業（status='provisional'）のメンバー管理: 招待・権限変更・除外は企業ステータスに関係なく許可する。仮登録でブロックされるのは「案件応募/マッチング」のみ（Requirement 2.13 準拠）。メンバー管理は企業設立直後から必要な基本機能であるため

---

## 設計方針

### 招待コードの設計判断

**採用案: 企業の `referral_code` を招待コードとして兼用する**

理由：
- design.md の DB スキーマに招待コード専用テーブルは存在しない
- companies テーブルの `referral_code` は企業作成時に自動生成済み（Task 8）
- design.md の CompanyService に `generateInviteCode(companyId)` メソッドがあるが、これは既存の referral_code を返す/再生成する操作として解釈できる
- 1 つのコードで「ユーザー招待」と「企業紹介」（Task 31）の両方をカバーする
  - ユーザー招待: 新規ユーザーが企業に参加する際に使用（本タスク）
  - 企業紹介: 紹介コード経由の新規企業登録時に紹介実績としてカウント（Task 31）

**見送った案: 招待コード専用テーブルを新設する**

見送り理由：
- design.md に定義されていないテーブルを追加することは設計逸脱に該当
- 有効期限・使用回数制限は requirements に明示されていない
- referral_code の兼用で要件を満たせる
- 将来的に招待管理の高度化が必要になった場合に検討する

### DB ベース権限検証ヘルパー（codex レビュー指摘対応）

JWT の role/company_id は降格・除外後も旧値が残るため、admin 操作を行うエンドポイントでは DB から最新のユーザー情報を取得して検証する。

```typescript
// src/lib/companies/members.ts に追加

/**
 * DB から最新の role/company_id を取得し、admin 権限を検証する。
 * JWT の role はキャッシュ値のため、降格/除外直後に旧権限で操作される脆弱性を防止する。
 */
async function requireCompanyAdminFromDb(
  jwtUser: JWTPayload,
  companyId: string,
): Promise<{ userId: string; companyId: string; role: 'admin' }> {
  const supabase = createAdminClient()
  const { data: dbUser } = await supabase
    .from('users')
    .select('id, company_id, role')
    .eq('id', jwtUser.user_id)
    .single()

  if (!dbUser || dbUser.company_id !== companyId || dbUser.role !== 'admin') {
    throw new ForbiddenError('Admin role required')
  }
  return { userId: dbUser.id, companyId: dbUser.company_id, role: 'admin' as const }
}
```

このヘルパーは以下のエンドポイントで使用する:
- GET /api/companies/[id]/invite
- POST /api/companies/[id]/invite/regenerate
- PATCH /api/companies/[id]/members/[userId]
- DELETE /api/companies/[id]/members/[userId]

GET /api/companies/[id]/members（メンバー一覧）は閲覧のみのため、JWT の company_id チェックで十分（DB 検証は不要）。

### 招待コードの正規化

招待コード入力時の大文字小文字・前後空白の不一致を防止する:

```typescript
// 入力の正規化（API Route 内で適用）
function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase()
}
```

- `generateReferralCode()` は大文字のみ生成する（Task 8 の仕様）
- DB の `referral_code` は大文字で保存されている
- ユーザー入力は `trim().toUpperCase()` で正規化してから DB 照合する

### ルートパラメータの UUID バリデーション

`[id]` および `[userId]` パラメータは UUID 形式を検証する:

```typescript
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isValidUUID(value: string): boolean {
  return UUID_REGEX.test(value)
}
```

不正な形式の場合は DB クエリ前に 400 Bad Request を返す。

### RPC 例外 → HTTP エラーマッピング

RPC 関数の RAISE EXCEPTION を API Route でキャッチし、適切な HTTP ステータスに変換する:

| RPC 例外 | HTTP ステータス | エラーメッセージ |
|----------|----------------|----------------|
| `INVALID_INVITE_CODE` | 404 Not Found | `INVALID_INVITE_CODE` |
| `USER_ALREADY_IN_COMPANY` | 409 Conflict | `Already belongs to a company` |
| `FAILED_TO_JOIN` | 500 Internal Server Error | `Failed to join company` |
| `CANNOT_CHANGE_OWN_ROLE` | 400 Bad Request | `Cannot change own role` |
| `INVALID_ROLE` | 400 Bad Request | `Invalid role` |
| `MEMBER_NOT_FOUND` | 404 Not Found | `Member not found` |
| `LAST_ADMIN_CANNOT_DEMOTE` | 400 Bad Request | `At least one admin required` |
| `CANNOT_REMOVE_SELF` | 400 Bad Request | `Cannot remove yourself` |
| `LAST_ADMIN_CANNOT_REMOVE` | 400 Bad Request | `At least one admin required` |

マッピング実装:

```typescript
function mapRpcErrorToResponse(error: { message: string }): NextResponse {
  const msg = error.message
  if (msg.includes('INVALID_INVITE_CODE')) return NextResponse.json({ error: 'INVALID_INVITE_CODE' }, { status: 404 })
  if (msg.includes('USER_ALREADY_IN_COMPANY')) return NextResponse.json({ error: 'Already belongs to a company' }, { status: 409 })
  if (msg.includes('CANNOT_CHANGE_OWN_ROLE')) return NextResponse.json({ error: 'Cannot change own role' }, { status: 400 })
  if (msg.includes('MEMBER_NOT_FOUND')) return NextResponse.json({ error: 'Member not found' }, { status: 404 })
  if (msg.includes('LAST_ADMIN')) return NextResponse.json({ error: 'At least one admin required' }, { status: 400 })
  if (msg.includes('CANNOT_REMOVE_SELF')) return NextResponse.json({ error: 'Cannot remove yourself' }, { status: 400 })
  // デフォルト
  console.error('RPC error:', msg)
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
}
```

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| POST | `/api/companies/join` | 招待コードで企業に参加 | 認証済み + SMS認証済み + 企業未所属 |
| GET | `/api/companies/[id]/invite` | 招待コード/リンク取得 | 認証済み + SMS認証済み + 対象企業の admin |
| POST | `/api/companies/[id]/invite/regenerate` | 招待コード再生成 | 認証済み + SMS認証済み + 対象企業の admin |
| GET | `/api/companies/[id]/members` | 所属ユーザー一覧取得 | 認証済み + SMS認証済み + 対象企業のメンバー |
| PATCH | `/api/companies/[id]/members/[userId]` | 権限変更 | 認証済み + SMS認証済み + 対象企業の admin |
| DELETE | `/api/companies/[id]/members/[userId]` | ユーザー除外 | 認証済み + SMS認証済み + 対象企業の admin |

### API 詳細設計

#### 1. POST /api/companies/join — 招待コードで企業参加

Task 7 plan で定義済みの API コントラクトに準拠する。

```
POST /api/companies/join
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null でない → 409 Conflict。JWT company_id で判定後、RPC 内でも DB 二重チェック）
4. 入力バリデーション（inviteCode: 英数字、1〜20文字）
5. 招待コード正規化（trim + toUpperCase）
6. RPC 関数 join_company_by_invite_code 呼び出し:
   a. companies テーブルから referral_code で企業を検索
   b. 企業が存在しない → エラー（INVALID_INVITE_CODE）
   c. users テーブルの company_id と role='member' を UPDATE
6. JWT 再発行（company_id と role を反映）
7. レスポンス: 200 OK + { companyId, companyName } + Set-Cookie（新JWT）
```

**リクエスト/レスポンス:**

```typescript
// Request
{ inviteCode: string }

// Response 200 + Set-Cookie
{ companyId: string, companyName: string }

// Error responses
// 401: { error: 'Unauthorized' }
// 403: { error: 'Phone verification required' }
// 404: { error: 'INVALID_INVITE_CODE' }
// 409: { error: 'Already belongs to a company' }
```

#### 2. GET /api/companies/[id]/invite — 招待情報取得

```
GET /api/companies/[id]/invite
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID バリデーション（id パラメータ）
4. requireCompanyAdminFromDb(user, id) — DB からロール再取得（403）
5. admin client で companies から referral_code を取得
6. inviteUrl を `${NEXT_PUBLIC_APP_URL}/auth/register?invite=${code}` で生成
   - NEXT_PUBLIC_APP_URL 未設定時は 500 エラー
7. レスポンス: 200 OK + { inviteCode, inviteUrl }
```

```typescript
// Response 200
{
  inviteCode: string,
  inviteUrl: string  // e.g., "https://app.example.com/auth/register?invite=ABCD1234"
}
```

**環境変数**: `NEXT_PUBLIC_APP_URL` を使用（Task 4 LINE ログインで既に使用中）。未設定時は 500 を返す。

#### 3. POST /api/companies/[id]/invite/regenerate — 招待コード再生成

```
POST /api/companies/[id]/invite/regenerate
  ↓
1. getCurrentUser() — JWT 検証
2. phone_verified チェック
3. UUID バリデーション（id パラメータ）
4. requireCompanyAdminFromDb(user, id) — DB からロール再取得
5. 新しい referral_code を生成（generateReferralCode()）
6. admin client で companies の referral_code を UPDATE（UNIQUE 制約リトライ最大 3 回）
7. inviteUrl を `${NEXT_PUBLIC_APP_URL}/auth/register?invite=${code}` で生成
8. レスポンス: 200 OK + { inviteCode, inviteUrl }
```

再生成により旧コードは即座に無効化される。

#### 4. GET /api/companies/[id]/members — 所属ユーザー一覧

```
GET /api/companies/[id]/members
  ↓
1. getCurrentUser() — JWT 検証
2. phone_verified チェック
3. UUID バリデーション（id パラメータ）
4. company_id === id チェック（所属企業のメンバーのみ閲覧可 — JWT の company_id で十分）
5. admin client で users から company_id === id のレコードを取得
6. レスポンス: 200 OK + { members: [...] }
```

```typescript
// Response 200
{
  members: Array<{
    id: string
    displayName: string
    avatarUrl: string | null
    role: 'admin' | 'member'
    jobCategory: string | null
    createdAt: string  // ISO 8601
  }>
}
```

メンバー一覧のソート: role 優先（admin → member）、同 role 内は createdAt 昇順。

#### 5. PATCH /api/companies/[id]/members/[userId] — 権限変更

```
PATCH /api/companies/[id]/members/[userId]
  ↓
1. getCurrentUser() — JWT 検証
2. phone_verified チェック
3. UUID バリデーション（id, userId パラメータ）
4. requireCompanyAdminFromDb(user, id) — DB からロール再取得
5. 自分自身への操作チェック（user_id === userId → 400）
6. 入力バリデーション（role: 'admin' | 'member'）
7. RPC 関数 change_member_role 呼び出し:
   a. 対象ユーザーが同一企業に所属しているか確認
   b. admin → member への変更時: 残り admin が 1 人以上であることを確認
   c. users テーブルの role を UPDATE
6. レスポンス: 200 OK + { userId, role }
```

**制約:**
- 自分自身の権限は変更不可（admin が自分を member にして管理者不在になるのを防止）
- admin → member 変更時、他に admin が最低 1 人残ることを保証

```typescript
// Request
{ role: 'admin' | 'member' }

// Response 200
{ userId: string, role: 'admin' | 'member' }

// Error responses
// 400: { error: 'Cannot change own role' }
// 400: { error: 'At least one admin required' }
// 404: { error: 'Member not found' }
```

#### 6. DELETE /api/companies/[id]/members/[userId] — ユーザー除外

```
DELETE /api/companies/[id]/members/[userId]
  ↓
1. getCurrentUser() — JWT 検証
2. phone_verified チェック
3. UUID バリデーション（id, userId パラメータ）
4. requireCompanyAdminFromDb(user, id) — DB からロール再取得
5. 自分自身への操作チェック（user_id === userId → 400）
6. RPC 関数 remove_company_member 呼び出し:
   a. 対象ユーザーが同一企業に所属しているか確認
   b. 対象ユーザーが admin の場合: 残り admin が 1 人以上であることを確認
   c. users テーブルの company_id を NULL、role を 'member' に UPDATE
5. レスポンス: 200 OK + { success: true }
```

**除外されたユーザーの状態:**
- `company_id = NULL` — 企業未所属に戻る
- `role = 'member'` — デフォルトのロールに戻す
- JWT は古い company_id を持つが、次回の API 呼び出し時に DB との不整合が検出される
  - ミドルウェアは JWT の company_id をヘッダーに注入するが、API Route は DB を直接参照するため安全
  - 除外後のアクセスで 403 を返し、ログイン画面にリダイレクト
  - 除外されたユーザーが再ログイン（LINE ログイン）すると、新しい JWT が発行され company_id=null の状態になる

```typescript
// Response 200
{ success: true }

// Error responses
// 400: { error: 'Cannot remove yourself' }
// 400: { error: 'At least one admin required' }
// 404: { error: 'Member not found' }
```

### DB RPC 関数

Task 8 の `create_company_and_assign_admin` パターンに倣い、アトミック操作が必要な処理を RPC 関数として実装する。

#### 1. join_company_by_invite_code

```sql
CREATE OR REPLACE FUNCTION public.join_company_by_invite_code(
  p_invite_code TEXT,
  p_user_id UUID
)
RETURNS TABLE(company_id UUID, company_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_id UUID;
  v_company_name TEXT;
  v_user_company_id UUID;
BEGIN
  -- ユーザーが既に企業に所属していないことを確認
  SELECT u.company_id INTO v_user_company_id
  FROM users u WHERE u.id = p_user_id;

  IF v_user_company_id IS NOT NULL THEN
    RAISE EXCEPTION 'USER_ALREADY_IN_COMPANY';
  END IF;

  -- 招待コード（= referral_code）で企業を検索
  SELECT c.id, c.name INTO v_company_id, v_company_name
  FROM companies c WHERE c.referral_code = p_invite_code;

  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_INVITE_CODE';
  END IF;

  -- ユーザーを企業に参加（member ロール）
  UPDATE users
  SET company_id = v_company_id,
      role = 'member',
      updated_at = NOW()
  WHERE id = p_user_id
    AND company_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FAILED_TO_JOIN';
  END IF;

  RETURN QUERY SELECT v_company_id, v_company_name;
END;
$$;

-- 実行権限を service_role のみに制限
REVOKE EXECUTE ON FUNCTION public.join_company_by_invite_code FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.join_company_by_invite_code FROM anon;
REVOKE EXECUTE ON FUNCTION public.join_company_by_invite_code FROM authenticated;
GRANT EXECUTE ON FUNCTION public.join_company_by_invite_code TO service_role;
```

#### 2. change_member_role

```sql
CREATE OR REPLACE FUNCTION public.change_member_role(
  p_company_id UUID,
  p_target_user_id UUID,
  p_requesting_user_id UUID,
  p_new_role TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_company_id UUID;
  v_target_current_role TEXT;
  v_admin_count INT;
BEGIN
  -- 自分自身のロール変更を禁止
  IF p_target_user_id = p_requesting_user_id THEN
    RAISE EXCEPTION 'CANNOT_CHANGE_OWN_ROLE';
  END IF;

  -- ロール値の検証
  IF p_new_role NOT IN ('admin', 'member') THEN
    RAISE EXCEPTION 'INVALID_ROLE';
  END IF;

  -- リクエスト元が同一企業の admin であることを DB で確認（防御層）
  PERFORM 1 FROM users
  WHERE id = p_requesting_user_id
    AND company_id = p_company_id
    AND role = 'admin';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REQUESTING_USER_NOT_ADMIN';
  END IF;

  -- 対象ユーザーが同一企業に所属しているか確認（FOR UPDATE でロック）
  SELECT company_id, role INTO v_target_company_id, v_target_current_role
  FROM users WHERE id = p_target_user_id FOR UPDATE;

  IF v_target_company_id IS NULL OR v_target_company_id != p_company_id THEN
    RAISE EXCEPTION 'MEMBER_NOT_FOUND';
  END IF;

  -- 既に同じロールなら何もしない
  IF v_target_current_role = p_new_role THEN
    RETURN;
  END IF;

  -- admin → member 変更時: 最低 1 人の admin が残ることを確認（FOR UPDATE でロック）
  IF v_target_current_role = 'admin' AND p_new_role = 'member' THEN
    SELECT COUNT(*) INTO v_admin_count
    FROM users
    WHERE company_id = p_company_id AND role = 'admin'
    FOR UPDATE;

    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'LAST_ADMIN_CANNOT_DEMOTE';
    END IF;
  END IF;

  -- ロール変更
  UPDATE users
  SET role = p_new_role,
      updated_at = NOW()
  WHERE id = p_target_user_id
    AND company_id = p_company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FAILED_TO_UPDATE_ROLE';
  END IF;
END;
$$;

-- 実行権限を service_role のみに制限
REVOKE EXECUTE ON FUNCTION public.change_member_role FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.change_member_role FROM anon;
REVOKE EXECUTE ON FUNCTION public.change_member_role FROM authenticated;
GRANT EXECUTE ON FUNCTION public.change_member_role TO service_role;
```

#### 3. remove_company_member

```sql
CREATE OR REPLACE FUNCTION public.remove_company_member(
  p_company_id UUID,
  p_target_user_id UUID,
  p_requesting_user_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_company_id UUID;
  v_target_role TEXT;
  v_admin_count INT;
BEGIN
  -- 自分自身の除外を禁止
  IF p_target_user_id = p_requesting_user_id THEN
    RAISE EXCEPTION 'CANNOT_REMOVE_SELF';
  END IF;

  -- リクエスト元が同一企業の admin であることを DB で確認（防御層）
  PERFORM 1 FROM users
  WHERE id = p_requesting_user_id
    AND company_id = p_company_id
    AND role = 'admin';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REQUESTING_USER_NOT_ADMIN';
  END IF;

  -- 対象ユーザーが同一企業に所属しているか確認（FOR UPDATE でロック）
  SELECT company_id, role INTO v_target_company_id, v_target_role
  FROM users WHERE id = p_target_user_id FOR UPDATE;

  IF v_target_company_id IS NULL OR v_target_company_id != p_company_id THEN
    RAISE EXCEPTION 'MEMBER_NOT_FOUND';
  END IF;

  -- admin を除外する場合: 最低 1 人の admin が残ることを確認（FOR UPDATE でロック）
  IF v_target_role = 'admin' THEN
    SELECT COUNT(*) INTO v_admin_count
    FROM users
    WHERE company_id = p_company_id AND role = 'admin'
    FOR UPDATE;

    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'LAST_ADMIN_CANNOT_REMOVE';
    END IF;
  END IF;

  -- ユーザーを企業から除外（company_id = NULL, role = 'member' に戻す）
  UPDATE users
  SET company_id = NULL,
      role = 'member',
      updated_at = NOW()
  WHERE id = p_target_user_id
    AND company_id = p_company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FAILED_TO_REMOVE';
  END IF;
END;
$$;

-- 実行権限を service_role のみに制限
REVOKE EXECUTE ON FUNCTION public.remove_company_member FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.remove_company_member FROM anon;
REVOKE EXECUTE ON FUNCTION public.remove_company_member FROM authenticated;
GRANT EXECUTE ON FUNCTION public.remove_company_member TO service_role;
```

### 所属ユーザー一覧画面

`/company/members` ページを実装する。Server Component + Client Component のハイブリッド構成（Task 7 と同パターン）。

**画面構成:**

```
[企業名]
[メンバー管理]

┌──────────────────────────────────────────┐
│ 招待セクション（admin のみ表示）            │
│ ┌────────────────────────────────────┐   │
│ │ 招待コード: ABCD1234  [コピー]      │   │
│ │ 招待リンク: https://...  [コピー]   │   │
│ │ [コードを再生成する]                │   │
│ └────────────────────────────────────┘   │
└──────────────────────────────────────────┘

┌──────────────────────────────────────────┐
│ メンバー一覧                              │
│ ┌────────────────────────────────────┐   │
│ │ [avatar] 田中太郎                   │   │
│ │ 管理者           [権限変更] [除外]  │   │
│ ├────────────────────────────────────┤   │
│ │ [avatar] 山田花子                   │   │
│ │ メンバー         [権限変更] [除外]  │   │
│ └────────────────────────────────────┘   │
└──────────────────────────────────────────┘
```

**実装コンポーネント:**

| ファイル | 役割 |
|---------|------|
| `src/app/company/members/page.tsx` | Server Component — 認証チェック、メンバーデータ取得 |
| `src/components/company/InviteSection.tsx` | Client Component — 招待コード表示、コピー、再生成 |
| `src/components/company/MemberList.tsx` | Client Component — メンバー一覧、権限変更、除外操作 |
| `src/components/company/MemberCard.tsx` | メンバー 1 人分の表示カード |

**admin / member の表示差分:**
- admin: 招待セクション表示、各メンバーに操作ボタン表示（自分自身は操作不可）
- member: 招待セクション非表示、メンバー一覧は閲覧のみ（操作ボタンなし）

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `supabase/migrations/20260313100000_create_invitation_rpc.sql` | join_company_by_invite_code RPC 関数 |
| `supabase/migrations/20260313100001_create_member_management_rpc.sql` | change_member_role, remove_company_member RPC 関数 |
| `src/app/api/companies/join/route.ts` | POST /api/companies/join（企業参加） |
| `src/app/api/companies/[id]/invite/route.ts` | GET /api/companies/[id]/invite（招待情報取得） |
| `src/app/api/companies/[id]/invite/regenerate/route.ts` | POST /api/companies/[id]/invite/regenerate（コード再生成） |
| `src/app/api/companies/[id]/members/route.ts` | GET /api/companies/[id]/members（メンバー一覧） |
| `src/app/api/companies/[id]/members/[userId]/route.ts` | PATCH（権限変更）+ DELETE（除外） |
| `src/lib/companies/members.ts` | メンバー関連のヘルパー関数（レスポンス変換等） |
| `src/app/company/members/page.tsx` | 所属ユーザー一覧ページ（Server Component） |
| `src/components/company/InviteSection.tsx` | 招待コードセクション |
| `src/components/company/MemberList.tsx` | メンバー一覧 + 操作 |
| `src/components/company/MemberCard.tsx` | メンバーカード |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| なし | 既存ファイルの変更は不要 |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/companies/members.test.ts` | メンバーヘルパー関数の単体テスト |
| `src/__tests__/integration/companies/join.test.ts` | 企業参加 API の統合テスト |
| `src/__tests__/integration/companies/members.test.ts` | メンバー管理 API の統合テスト |
| `src/__tests__/unit/components/company/InviteSection.test.tsx` | 招待セクションのユニットテスト |
| `src/__tests__/unit/components/company/MemberList.test.tsx` | メンバー一覧のユニットテスト |

---

## 実装ステップ

### Step 0: Task 7 InviteCodeForm との整合確認（codex レビュー指摘対応）

Task 7 plan で定義された `POST /api/companies/join` のリクエストフォーマットと本 Plan の実装が一致することを確認する。

確認項目：
1. パラメータ名: `inviteCode`（Task 7 plan で定義済み）
2. URL クエリパラメータ名: `invite`（招待リンク `?invite=ABCD1234` → InviteCodeForm がプリフィルに使用）
3. エラーレスポンス形式: `{ error: 'INVALID_INVITE_CODE' }` 等（Task 7 plan のコントラクトに準拠）

**これは実装開始前に確認し、不整合があれば本 Plan を修正する。**

### Step 1: DB マイグレーション — 企業参加 RPC 関数

`supabase/migrations/20260313100000_create_invitation_rpc.sql` を作成。

内容：
1. `join_company_by_invite_code` 関数を定義（設計方針セクション参照）
2. 関数実行権限を service_role のみに制限

`npx supabase db reset` で適用確認。

**検証**: RPC 関数がエラーなくマイグレーション適用されること。

**コミットポイント**: `feat: add RPC function for joining company by invite code`

### Step 2: DB マイグレーション — メンバー管理 RPC 関数

`supabase/migrations/20260313100001_create_member_management_rpc.sql` を作成。

内容：
1. `change_member_role` 関数を定義
2. `remove_company_member` 関数を定義
3. 両関数の実行権限を service_role のみに制限

`npx supabase db reset` で適用確認。

**検証**: RPC 関数がエラーなくマイグレーション適用されること。

**コミットポイント**: `feat: add RPC functions for member role change and removal`

### Step 3: メンバーヘルパー関数 + DB 権限検証 + エラーマッピング

`src/lib/companies/members.ts`:
- `memberRowToResponse(row)` — DB 行からレスポンス形式への変換（スネーク→キャメル）
- `requireCompanyAdminFromDb(jwtUser, companyId)` — DB から最新の role/company_id を取得して admin 検証
- `normalizeInviteCode(code)` — 招待コード正規化（trim + toUpperCase）
- `isValidUUID(value)` — UUID 形式バリデーション
- `mapRpcErrorToResponse(error)` — RPC 例外 → HTTP エラーレスポンス変換
- 型定義: `MemberResponse`

テスト: `src/__tests__/unit/companies/members.test.ts`
- memberRowToResponse の変換検証
- normalizeInviteCode の正規化検証（小文字→大文字、前後空白除去）
- isValidUUID の正常/異常ケース
- mapRpcErrorToResponse の全エラーマッピング検証

**コミットポイント**: `feat: add member helpers with DB-based admin verification`

### Step 4: POST /api/companies/join 実装

`src/app/api/companies/join/route.ts`:
- getCurrentUser() で認証
- phone_verified + company_id=null チェック
- inviteCode の入力バリデーション
- RPC 関数 `join_company_by_invite_code` 呼び出し
- JWT 再発行（company_id + role=member を反映）
- Task 7 plan のコントラクトに準拠したレスポンス

テスト: `src/__tests__/integration/companies/join.test.ts`

| テスト | 検証内容 |
|--------|---------|
| 正常系: 企業参加 | 200 OK、JWT に company_id と role=member |
| SMS 未認証 | 403 |
| 既に企業所属 | 409 |
| 存在しない招待コード | 404 |
| 空の招待コード | 400 |
| 未認証 | 401 |

**コミットポイント**: `feat: implement company join API with invite code`

### Step 5: GET /api/companies/[id]/invite + POST regenerate 実装

`src/app/api/companies/[id]/invite/route.ts`:
- UUID バリデーション（id パラメータ）
- requireCompanyAdminFromDb() で DB ベースの admin 検証
- companies テーブルから referral_code を取得
- inviteUrl を `${process.env.NEXT_PUBLIC_APP_URL}/auth/register?invite=${code}` で生成
- `NEXT_PUBLIC_APP_URL` 未設定時は 500 エラーを返す

`src/app/api/companies/[id]/invite/regenerate/route.ts`:
- UUID バリデーション + requireCompanyAdminFromDb()
- generateReferralCode() で新コード生成
- companies テーブルの referral_code を UPDATE（UNIQUE 制約リトライ最大 3 回）

**コミットポイント**: `feat: implement invite code retrieval and regeneration APIs`

### Step 6: GET /api/companies/[id]/members 実装

`src/app/api/companies/[id]/members/route.ts`:
- 同一企業のメンバーのみアクセス可
- users テーブルから company_id で検索
- role 優先ソート（admin → member）、同 role 内は createdAt 昇順

**コミットポイント**: `feat: implement company members list API`

### Step 7: PATCH + DELETE /api/companies/[id]/members/[userId] 実装

`src/app/api/companies/[id]/members/[userId]/route.ts`:
- PATCH: RPC 関数 `change_member_role` 呼び出し
- DELETE: RPC 関数 `remove_company_member` 呼び出し
- 両方 admin のみ

テスト: `src/__tests__/integration/companies/members.test.ts`

| テスト | 検証内容 |
|--------|---------|
| メンバー一覧取得: 正常系（実行者=同社メンバー） | 200 OK、全メンバー返却 |
| メンバー一覧: 他社メンバーが実行 | 403 |
| 権限変更: admin が member を admin に昇格 | 200 OK、role 更新 |
| 権限変更: admin が他の admin を member に降格 | 200 OK、role 更新 |
| 権限変更: admin が自分自身を変更 | 400 |
| 権限変更: admin が唯一の admin を降格 | 400 |
| 権限変更: admin が他社メンバーを変更 | 404 |
| 権限変更: member が他メンバーを変更（実行者=member） | 403 |
| 権限変更: UUID 不正 | 400 |
| ユーザー除外: admin が member を除外 | 200 OK、対象の company_id=null |
| ユーザー除外: admin が自分自身を除外 | 400 |
| ユーザー除外: admin が唯一の admin を除外 | 400 |
| ユーザー除外: member が他メンバーを除外（実行者=member） | 403 |
| ユーザー除外: 降格済み旧 JWT で操作（JWT=admin, DB=member） | 403（DB ベース検証） |

**コミットポイント**: `feat: implement member role change and removal APIs`

### Step 8: 所属ユーザー一覧画面実装

`src/app/company/members/page.tsx` (Server Component):
- getCurrentUser() で認証・企業所属チェック
- admin client でメンバー一覧取得
- admin/member に応じてコンポーネントの props を分岐

`src/components/company/InviteSection.tsx`:
- 招待コード表示（読み取り専用入力フィールド）
- 招待リンク表示
- コピーボタン（navigator.clipboard.writeText）
- 「コードを再生成する」ボタン（確認ダイアログ付き）

`src/components/company/MemberList.tsx` + `MemberCard.tsx`:
- メンバー一覧表示
- admin の場合: 各メンバーに「権限変更」ドロップダウン + 「除外」ボタン
- 自分自身のカードは操作ボタン非表示
- 除外操作は確認ダイアログ付き

テスト: `src/__tests__/unit/components/company/InviteSection.test.tsx`
テスト: `src/__tests__/unit/components/company/MemberList.test.tsx`

**コミットポイント**: `feat: implement company members management page`

### Step 9: セルフレビュー・最終検証

```bash
npm run lint          # lint エラーゼロ
npm run type-check    # 型エラーゼロ
npm run test          # 全テスト通過
npm run build         # ビルド成功
```

- diff 読み
- 不要ファイル・デバッグコード確認
- セキュリティ確認（認可チェック漏れ、SQL インジェクション）

**コミットポイント**: `feat: implement user invitation and permission management (Task 11)`

---

## セキュリティ考慮事項

1. **認証・認可（多層防御）**:
   - 第 1 層: JWT 検証（全エンドポイント）
   - 第 2 層: `requireCompanyAdminFromDb()` による DB ベースの admin 検証（admin 操作エンドポイント）
   - 第 3 層: RPC 関数内での admin チェック（`REQUESTING_USER_NOT_ADMIN` 例外）
   - これにより、JWT の role が古い（降格/除外後）場合でも不正操作を防止する
2. **RPC 関数の SECURITY DEFINER**: 実行権限を service_role のみに制限（anon/authenticated からの直接呼び出し不可）
3. **レースコンディション防止**:
   - `join_company_by_invite_code`: `WHERE company_id IS NULL` で二重参加を防止
   - `change_member_role` / `remove_company_member`: `SELECT ... FOR UPDATE` で対象行をロックし、admin カウントチェックと UPDATE をアトミックに実行。同時降格/除外で 0 admin になることを防止
4. **自己操作制限**: 自分自身の権限変更・除外を禁止し、管理者不在を防止
5. **入力バリデーション**: inviteCode は正規化（trim + toUpperCase）+ 英数字チェック、role は 'admin'|'member' のみ、UUID パラメータは形式検証
6. **除外後のセッション**: company_id が DB と JWT で不整合になるが、admin 操作は `requireCompanyAdminFromDb()` が DB を参照するため安全。ページアクセスはミドルウェアが JWT の company_id を見てリダイレクトするが、次回 LINE ログインで JWT が更新される

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| RPC 関数のマイグレーション失敗 | `npx supabase db reset` でローカル確認。関数は独立しており他テーブルに影響なし |
| 招待コード（referral_code）を紹介コードと兼用することで紹介機能（Task 31）に影響 | referral_code のデータ構造は変更しない。Task 31 は紹介コード経由の企業登録を追跡する機能であり、本タスクとは操作対象が異なる（ユーザー参加 vs 企業紹介） |
| 除外されたユーザーの JWT が古い company_id を持つ | API は DB を直接参照するため安全。ミドルウェアのヘッダー注入は x-company-id で古い値が入るが、API Route は getCurrentUser() + DB チェックで正しい状態を判定 |
| admin カウントのレースコンディション | RPC 関数内で `SELECT ... FOR UPDATE` による行ロック + カウント + 更新をアトミックに実行。同時リクエストはロック待ちで直列化される |
| JWT role が古い状態での admin 操作（codex 指摘） | `requireCompanyAdminFromDb()` で DB から最新 role を取得して検証。RPC 関数内でも二重チェック |
| 招待コード再生成時の UNIQUE 制約違反 | Task 8 と同じ generateReferralCode() + 最大 3 回リトライで対応 |

**ロールバック**: 個別コミットのため `git revert` で戻せる。RPC 関数は `DROP FUNCTION` で除去可能。

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| メンバーヘルパー: snake→camel 変換 | 全フィールドの正確な変換 |
| InviteSection コンポーネント | コード表示、コピー動作、再生成ボタン |
| MemberList コンポーネント | メンバー表示、admin/member の操作差分 |

### 統合テスト（Vitest + Supabase ローカル）

Step 4, 7 の表を参照。

### 手動検証（開発環境）

1. LINE ログイン → SMS 認証 → 企業作成（admin になる）
2. GET /api/companies/[id]/invite で招待コード取得
3. 別ユーザーで LINE ログイン → SMS 認証 → POST /api/companies/join で企業参加
4. GET /api/companies/[id]/members でメンバー一覧確認（2 名表示）
5. PATCH で member → admin に変更 → 確認
6. PATCH で admin → member に変更（最後の admin でない場合）→ 確認
7. DELETE でメンバー除外 → 確認（company_id=null）
8. 除外されたユーザーが /dashboard にアクセスできないことを確認
9. `/company/members` ページで一覧表示・操作確認

---

## 未決事項

1. **除外通知**: 除外されたユーザーへの通知（アプリ内通知/LINE 通知）は Task 22/23（通知機能）の実装後に追加。現時点ではスコープ外
2. **退会機能**: ユーザーが自発的に企業を離脱する機能は requirements に明示なし。管理者による除外のみ対応
3. **招待コード再生成の確認**: 再生成すると旧コードが即座に無効化される。進行中の招待フローに影響する可能性があるが、UX 上の注意事項として UI で警告表示する

**解決済み（Step 0 で対応）:**
- ~~招待コードの URL パラメータ名~~ → `invite` で確定（Task 7 plan との整合確認を Step 0 で実施）

---

## Codex レビュー結果

**Verdict: NEEDS WORK** → 指摘事項を全て反映済み

### 対応した指摘

1. **JWT のみの権限判定の脆弱性** → `requireCompanyAdminFromDb()` を導入し、admin 操作エンドポイントで DB から最新の role/company_id を再取得。RPC 関数内にも admin チェックを追加（多層防御）
2. **仮登録企業のアクセス制限の整合性** → 前提条件セクションに明記（メンバー管理は企業ステータスに関係なく許可）
3. **UUID バリデーション** → 全ルートパラメータに `isValidUUID()` チェックを追加
4. **RPC 例外→HTTP エラーマッピング** → `mapRpcErrorToResponse()` を設計方針セクションに追加
5. **inviteUrl の環境変数** → `NEXT_PUBLIC_APP_URL` を明示、未設定時 500 エラー
6. **テスト記述の曖昧さ** → 実行者/対象を明示（例: 「member が他メンバーを除外（実行者=member）」）
7. **admin 数の同時変更レース** → RPC 関数に `SELECT ... FOR UPDATE` を追加
8. **招待コードの大文字小文字** → `normalizeInviteCode()` を追加（trim + toUpperCase）
9. **Task 7 InviteCodeForm との整合** → Step 0 として実装ステップに追加（未決事項から昇格）

---

## 実装 PR

_（実装後に記載）_
