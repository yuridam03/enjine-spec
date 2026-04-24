# Task 4: LINE ログイン実装 Plan

**日付:** 2026-03-12
**タグ:** auth, line-login, oauth, oidc, jwt, session
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリの認証基盤として LINE Login を実装する。
LINE OAuth 2.0 / OpenID Connect フローによるログイン・新規登録、
LINE プロフィールの取得・保存、JWT によるセッション管理、ログアウト処理を提供する。

本 Plan は task.md のタスク 4（LINE ログイン実装）をカバーする。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。
> 本 Plan 作成時点でタスク 4 は未実装。

## 非ゴール（今回やらないこと）

- SMS 認証実装（タスク 5）
- 電話番号変更・再認証フロー（タスク 6）
- 初回登録フロー画面（SMS 認証 UI、企業選択 UI）（タスク 7）
- LINE Messaging API 連携（タスク 23）
- LINE アカウント連携解除（Requirement 1.8 — タスク 4 スコープ外、別途タスク化を推奨）
- ログイン画面の UI デザイン（最小限のリダイレクトのみ）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - Supabase クライアント（client/server/admin）設定済み
  - DB スキーマ・RLS ポリシー・型定義は Phase 1 で完了
  - カスタム認証（LINE Login + JWT）を使用し、Supabase Auth は使わない方針が確定
  - RLS ヘルパー関数（`public.requesting_user_id()`, `public.requesting_user_company_id()`）設定済み

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- LINE Login チャネル（LINE Developers Console）は手動作成。Plan は設定手順を文書化
- JWT ライブラリは `jose`（design.md の AuthService 仕様）
- LINE SDK パッケージは不要。OAuth 2.0 / OIDC REST API を直接利用（`fetch`）
- design.md 記載の LINE Login 認証方式: Channel ID + Channel Secret
- Supabase Auth は使わない（Phase 1 plan で確定済み）
- requirements.md AC 1.1: 「LINEログイン（OAuth 2.0 / OpenID Connect）」 → OIDC 準拠が必須

### DB スキーマ制約: phone_number NOT NULL 問題

design.md のスキーマでは `users.phone_number TEXT UNIQUE NOT NULL` だが、
LINE ログイン時点では電話番号が未取得（SMS 認証はタスク 5）。

**対応方針**: マイグレーションで `phone_number` の `NOT NULL` 制約を除去する。

```sql
ALTER TABLE users ALTER COLUMN phone_number DROP NOT NULL;
```

理由:
- design.md の AuthService は `handleLineCallback(code)` で「ユーザー作成/ログイン」を定義
- ユーザー作成は LINE コールバック時に行われるが、電話番号は SMS 認証（タスク 5）で設定
- PostgreSQL の UNIQUE 制約は NULL を複数許容するため、UNIQUE 制約の変更は不要
- ドメイン型 `User.phoneNumber` を `string | null` に更新

これは design.md の「論理フロー」と「スキーマ制約」の不整合を解消する最小限の変更であり、
requirements.md の要件（AC 1.1 + AC 1.2 の順序）に準拠する。

---

## 設計方針

### 認証フロー概要

```
[ユーザー] → /api/auth/line/login → [LINE 認証画面]
                                          ↓ 認可コード + state
[LINE] → /api/auth/line/callback → state 検証（CSRF防止）
                                  → アクセストークン + id_token 取得
                                  → id_token 検証（OIDC: iss, aud, exp, nonce）
                                  → LINE プロフィール取得
                                  → DB ユーザー UPSERT
                                  → JWT 発行（httpOnly cookie）
                                  → リダイレクト
```

### LINE OAuth 2.0 / OIDC フロー詳細

1. `/api/auth/line/login`（GET）
   - CSRF 防止用 `state` パラメータを生成（`crypto.randomUUID()`）
   - OIDC リプレイ攻撃防止用 `nonce` パラメータを生成（`crypto.randomUUID()`）
   - `state` と `nonce` を httpOnly cookie に保存（有効期限 10 分、SameSite=Lax、Secure=本番時のみ）
   - LINE 認可 URL を構築してリダイレクト
     - `scope=profile openid`（OIDC 必須）
     - `nonce` パラメータを含める

2. `/api/auth/line/callback`（GET）
   - `state` の一致を検証（CSRF 防止）、不一致時は state/nonce cookie を削除して 400 エラー
   - 認可コードをアクセストークンに交換
     - POST `https://api.line.me/oauth2/v2.1/token`
     - Content-Type: `application/x-www-form-urlencoded`（必須）
     - レスポンスに `id_token` が含まれる（scope に openid を指定したため）
   - **id_token 検証（OIDC 準拠）**:
     - JWT デコード・署名検証（LINE の公開鍵 or Channel Secret で HMAC 検証）
     - `iss` = `https://access.line.me` であること
     - `aud` = `LINE_CHANNEL_ID` であること
     - `exp` が現在時刻より未来であること
     - `nonce` が cookie に保存した値と一致すること
   - state/nonce cookie を削除
   - アクセストークンで LINE プロフィール取得（GET `https://api.line.me/v2/profile`）
   - `users` テーブルで UPSERT（`INSERT ... ON CONFLICT (line_user_id) DO UPDATE`）
     - 新規: `phone_number = NULL`, `phone_verified = false`, `company_id = NULL`, `role = 'member'`
     - 既存: `display_name`, `avatar_url` を更新
   - JWT 発行（アプリケーション JWT）を httpOnly cookie に設定
   - リダイレクト先の振り分け:
     - `phone_verified = false` or `company_id = NULL` → `/auth/register`
     - それ以外 → `/dashboard`

3. `/api/auth/logout`（POST）
   - JWT cookie を削除
   - レスポンス: 200 OK

### JWT 設計

| 項目 | 値 |
|------|-----|
| アルゴリズム | HS256 |
| シークレット | `JWT_SECRET` 環境変数 |
| 有効期限 | 7 日間 |
| 格納場所 | httpOnly, Secure(本番), SameSite=Lax, Path=/ の cookie |
| cookie 名 | `enjine_session` |

**JWT ペイロード（Claims）:**
```typescript
interface JWTPayload {
  user_id: string       // users.id (UUID)
  company_id: string | null  // users.company_id
  line_user_id: string  // LINE ユーザー ID
  role: 'admin' | 'member'
  phone_verified: boolean
  iat: number
  exp: number
}
```

**Cookie 属性の環境別設定:**
```typescript
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 60 * 60 * 24 * 7, // 7日
}
```

**JWT Claims の RLS 連携:**
Phase 1 で設定済みの `public.requesting_user_id()` は Supabase の `request.jwt.claims` から
`user_id` を抽出する。本タスクで発行する JWT のクレームに `user_id` を含めることで、
クライアント直接アクセス時（Realtime 等）に RLS が正しく機能する。

ただし、本タスク時点では API Routes は全て `service_role`（admin client）経由で DB 操作を行う。
RLS 経由のクライアント直接アクセスは将来タスク（Realtime メッセージ等）で有効化する。

### 外部 API リトライ戦略（design.md 準拠）

design.md のエラーハンドリング方針に従い、LINE API 呼び出しにリトライを実装する。

```typescript
// src/lib/auth/line.ts 内に fetchWithRetry ユーティリティを実装
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries: number = 3
): Promise<Response>
```

- 一時的なエラー（5xx、ネットワークエラー）は最大 3 回リトライ
- エクスポネンシャルバックオフ（1s → 2s → 4s）
- 4xx エラーはリトライせず即座にエラーを返す

### ミドルウェア設計

`middleware.ts` で全リクエストの JWT を検証し、認証状態に応じてルーティングを制御する。

```typescript
// 保護対象ルート（認証 + SMS認証 必須）
const PROTECTED_ROUTES = ['/dashboard', '/company', '/projects', '/messages', '/notifications', '/profile']

// 認証ルート（認証済みならリダイレクト）
const AUTH_ROUTES = ['/auth/login']

// 登録フロー（認証済み + SMS未認証のみアクセス可）
const REGISTRATION_ROUTES = ['/auth/register']

// 公開ルート（認証不要）
// /, /api/auth/*, /_next/*, favicon.ico 等
```

ミドルウェアの処理:
1. JWT cookie からトークン取得
2. トークン検証（`jose` で verify）
3. **保護対象ルートへの未認証アクセス** → `/auth/login` へリダイレクト
4. **保護対象ルートへの `phone_verified=false` アクセス** → `/auth/register` へリダイレクト（AC 1.4 準拠: SMS認証完了まで全機能ブロック）
5. **保護対象ルートへの `company_id=NULL` アクセス** → `/auth/register` へリダイレクト
6. 認証ルートへの認証済みアクセス → `/dashboard` へリダイレクト
7. 有効な JWT の場合、リクエストヘッダーに `x-user-id`, `x-company-id` を設定（API Routes で利用）

> **注**: SMS 認証の実際のフローはタスク 5 で実装。本タスクでは phone_verified=false のユーザーを
> 保護ルートからブロックする「ゲート」のみを設置する。

```typescript
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
```

### セッションヘルパー

API Routes やサーバーコンポーネントから現在のユーザー情報を取得するためのヘルパー関数。

**Cookie 操作の責務分離:**
- **API Routes（Route Handler）**: `NextResponse` の cookie メソッドを使用（レスポンスに cookie をセット）
- **Server Components / Server Actions**: `cookies()` で読み取り専用アクセス
- **セッションヘルパー**: `cookies()` で JWT を読み取り検証する（読み取り専用）

```typescript
// src/lib/auth/session.ts
export async function getCurrentUser(): Promise<JWTPayload | null>
// → cookies() から JWT を読み取り、検証して返す（Server Component / API Route 共通）

export async function requireAuth(): Promise<JWTPayload>
// → getCurrentUser() の結果が null なら Error throw
```

**Cookie の書き込み（API Routes 内でのみ使用）:**
```typescript
// API Route 内で NextResponse に直接 cookie を設定する
// session.ts にはヘルパー定数のみ提供（cookie名、オプション）
export const SESSION_COOKIE_NAME = 'enjine_session'
export const SESSION_COOKIE_OPTIONS = { httpOnly: true, secure: ..., sameSite: 'lax', path: '/' }
```

### レート制限（Requirement 12: セキュリティ準拠）

認証エンドポイントへの濫用防止のため、簡易レート制限を実装する。

- 対象: `/api/auth/line/login`, `/api/auth/line/callback`
- 方式: IP ベースのインメモリレート制限（Map + タイムスタンプ）
- 制限: 1 IP あたり 10 回/分
- 超過時: 429 Too Many Requests

> **注**: 本番環境では Vercel Edge Middleware や外部サービスでのレート制限を推奨。
> 本タスクではアプリケーションレベルの簡易実装とする。

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/lib/auth/jwt.ts` | JWT 生成・検証（jose） |
| `src/lib/auth/line.ts` | LINE OAuth/OIDC ユーティリティ（認可 URL 生成、トークン交換、id_token 検証、プロフィール取得、リトライ付き fetch） |
| `src/lib/auth/session.ts` | セッションヘルパー（getCurrentUser, requireAuth, cookie 定数） |
| `src/lib/auth/rate-limit.ts` | 簡易レート制限ユーティリティ |
| `src/app/api/auth/line/login/route.ts` | LINE ログイン API |
| `src/app/api/auth/line/callback/route.ts` | LINE コールバック API |
| `src/app/api/auth/logout/route.ts` | ログアウト API |
| `src/middleware.ts` | ルート保護ミドルウェア（JWT検証 + phone_verified + company_id チェック） |
| `supabase/migrations/20260312100000_alter_users_phone_nullable.sql` | phone_number NOT NULL 除去 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `package.json` | `jose` パッケージ追加 |
| `src/types/domain.ts` | `User.phoneNumber` を `string \| null` に変更 |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/auth/jwt.test.ts` | JWT 生成・検証の単体テスト |
| `src/__tests__/unit/auth/line.test.ts` | LINE OAuth/OIDC ユーティリティの単体テスト（nonce, id_token検証含む） |
| `src/__tests__/unit/auth/rate-limit.test.ts` | レート制限の単体テスト |
| `src/__tests__/integration/auth/line-callback.test.ts` | LINE コールバックフローの統合テスト |

---

## 実装ステップ

### Step 1: 依存パッケージ追加

```bash
npm install jose
```

**検証**: `package.json` に `jose` が追加されていること。

### Step 2: DB マイグレーション（phone_number nullable 化）

`supabase/migrations/20260312100000_alter_users_phone_nullable.sql`:
```sql
-- phone_number を nullable に変更
-- LINE ログイン時点では電話番号が未取得（SMS 認証はタスク 5 で実装）
ALTER TABLE users ALTER COLUMN phone_number DROP NOT NULL;
```

`src/types/domain.ts` の `User.phoneNumber` を `string | null` に更新。

`npx supabase db reset` で適用確認。

**検証**: `INSERT INTO users (line_user_id, display_name) VALUES (...)` が phone_number なしで成功すること。

**コミット可能ポイント**: `feat: allow nullable phone_number for LINE-first registration`

### Step 3: JWT モジュール実装（jose）

`src/lib/auth/jwt.ts`:
- `signJWT(payload: Omit<JWTPayload, 'iat' | 'exp'>): Promise<string>` — JWT 生成（HS256, 7日有効期限）
- `verifyJWT(token: string): Promise<JWTPayload | null>` — JWT 検証（失敗時 null、ログ出力）
- `JWT_COOKIE_NAME = 'enjine_session'` — cookie 名定数
- `JWT_MAX_AGE = 60 * 60 * 24 * 7` — 有効期限（秒）
- `cookieOptions` — cookie 属性（httpOnly, secure, sameSite, path）

テスト: `src/__tests__/unit/auth/jwt.test.ts`
- 正常な JWT の生成と検証
- 期限切れ JWT の検証失敗
- 改ざん JWT の検証失敗（別シークレットで署名）
- ペイロードの正確な復元（全フィールド）

**検証**: テスト全通過。

### Step 4: LINE OAuth / OIDC ユーティリティ実装

`src/lib/auth/line.ts`:

#### 4.1 リトライ付き fetch
```typescript
async function fetchWithRetry(url: string, options: RequestInit, maxRetries = 3): Promise<Response>
```
- 5xx / ネットワークエラー: エクスポネンシャルバックオフで最大 3 回リトライ（1s → 2s → 4s）
- 4xx: リトライせず即座に返す

#### 4.2 認可 URL 生成
```typescript
function generateAuthUrl(state: string, nonce: string): string
```
- URL: `https://access.line.me/oauth2/v2.1/authorize`
- params: `response_type=code`, `client_id=LINE_CHANNEL_ID`, `redirect_uri=LINE_CALLBACK_URL`,
  `state`, `scope=profile openid`, `nonce`
- `redirect_uri` は環境変数 `LINE_CALLBACK_URL` と厳密一致（ハードコード禁止）

#### 4.3 トークン交換
```typescript
async function exchangeCodeForToken(code: string): Promise<LineTokenResponse>
```
- POST `https://api.line.me/oauth2/v2.1/token`
- Content-Type: `application/x-www-form-urlencoded`
- body: `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id`, `client_secret`
- `fetchWithRetry` を使用

#### 4.4 id_token 検証（OIDC 準拠）
```typescript
async function verifyIdToken(idToken: string, expectedNonce: string): Promise<LineIdTokenPayload>
```
- LINE id_token は Channel Secret を使った HMAC-SHA256 で署名されている
- 検証項目:
  - 署名検証（`jose` の `jwtVerify` + Channel Secret）
  - `iss` === `https://access.line.me`
  - `aud` === `LINE_CHANNEL_ID`
  - `exp` > 現在時刻
  - `nonce` === `expectedNonce`
- 検証失敗時は詳細エラーをログ出力し throw

#### 4.5 プロフィール取得
```typescript
async function getProfile(accessToken: string): Promise<LineProfile>
```
- GET `https://api.line.me/v2/profile`
- Authorization: Bearer {accessToken}
- `fetchWithRetry` を使用

型定義:
```typescript
interface LineTokenResponse {
  access_token: string
  token_type: string
  refresh_token: string
  expires_in: number
  scope: string
  id_token: string  // scope=openid 時は必ず含まれる
}

interface LineIdTokenPayload {
  iss: string
  sub: string       // LINE ユーザー ID
  aud: string
  exp: number
  iat: number
  nonce: string
  name?: string
  picture?: string
}

interface LineProfile {
  userId: string
  displayName: string
  pictureUrl?: string
  statusMessage?: string
}
```

テスト: `src/__tests__/unit/auth/line.test.ts`
- 認可 URL の正しい構築（client_id, redirect_uri, scope, state, **nonce** パラメータ検証）
- トークン交換: Content-Type が `application/x-www-form-urlencoded` であること
- id_token 検証: 正常系、nonce 不一致、iss 不一致、exp 期限切れ
- プロフィール取得: 正常応答、pictureUrl 未設定時の挙動
- fetchWithRetry: 5xx で 3 回リトライ、4xx でリトライなし
- API エラー時の適切なエラーハンドリング

**検証**: テスト全通過。

### Step 5: レート制限ユーティリティ実装

`src/lib/auth/rate-limit.ts`:
- IP ベースのインメモリ Map（IP → タイムスタンプ配列）
- `checkRateLimit(ip: string, maxRequests = 10, windowMs = 60000): boolean`
- 古いエントリは window 外を自動削除（メモリリーク防止）

テスト: `src/__tests__/unit/auth/rate-limit.test.ts`
- 制限内のリクエストは通過
- 制限超過で false を返す
- 時間経過でカウンターリセット

**検証**: テスト全通過。

### Step 6: セッションヘルパー実装

`src/lib/auth/session.ts`:
- `getCurrentUser(): Promise<JWTPayload | null>` — `cookies()` から JWT を読み取り `verifyJWT` で検証
- `requireAuth(): Promise<JWTPayload>` — 未認証なら `new Error('Unauthorized')` を throw
- `SESSION_COOKIE_NAME`, `SESSION_COOKIE_OPTIONS` — 定数エクスポート（API Routes で使用）

**注**: Cookie の書き込みは API Routes 内で `NextResponse` を使って行う。
`session.ts` は読み取り専用ヘルパー + 定数のみ。

**検証**: getCurrentUser が JWT の有無・有効性を正しく判定すること（手動確認 or テスト）。

### Step 7: API Routes 実装

#### 7.1 `/api/auth/line/login`（GET）
```
1. レート制限チェック（超過 → 429）
2. state = crypto.randomUUID()
3. nonce = crypto.randomUUID()
4. LINE 認可 URL を構築（state, nonce 含む）
5. NextResponse.redirect() で LINE へリダイレクト
6. レスポンスに state cookie, nonce cookie を設定
   - httpOnly, SameSite=Lax, Secure(本番), maxAge=600(10分)
```

#### 7.2 `/api/auth/line/callback`（GET）
```
1. レート制限チェック（超過 → 429）
2. query params から code, state, error を取得
3. error パラメータ存在 → /auth/login?error=line_denied にリダイレクト（ユーザーキャンセル）
4. cookie の state と比較（不一致 → state/nonce cookie 削除 → 400 エラー）
5. cookie から nonce を取得
6. state/nonce cookie を削除
7. LINE API でトークン交換（exchangeCodeForToken）
8. id_token 検証（verifyIdToken、nonce 照合）
9. LINE API でプロフィール取得（getProfile）
10. admin client で UPSERT:
    INSERT INTO users (line_user_id, display_name, avatar_url, phone_verified, role)
    VALUES ($1, $2, $3, false, 'member')
    ON CONFLICT (line_user_id) DO UPDATE
    SET display_name = EXCLUDED.display_name,
        avatar_url = EXCLUDED.avatar_url,
        updated_at = NOW()
    RETURNING *;
11. JWT 発行（user_id, company_id, line_user_id, role, phone_verified）
12. NextResponse.redirect() でリダイレクト
13. レスポンスに JWT cookie を設定
14. リダイレクト先:
    - phone_verified=false or company_id=NULL → /auth/register
    - それ以外 → /dashboard
```

#### 7.3 `/api/auth/logout`（POST）
```
1. NextResponse で JWT cookie を削除（maxAge=0, 同じ path/domain）
2. 200 OK レスポンス（JSON: { success: true }）
```

統合テスト: `src/__tests__/integration/auth/line-callback.test.ts`
- LINE API をモックしたコールバック処理の検証
- 新規ユーザー: UPSERT で INSERT、phone_number=NULL、phone_verified=false
- 既存ユーザー: UPSERT で UPDATE、display_name/avatar_url 更新
- 同時ログイン: line_user_id の UNIQUE 制約で UPSERT が競合なく処理される
- 不正 state → 400 エラー、state/nonce cookie 削除
- id_token の nonce 不一致 → エラーリダイレクト
- LINE API 5xx エラー → リトライ → 最終失敗 → エラーリダイレクト
- ユーザーキャンセル（error パラメータ） → エラーリダイレクト

**検証**: テスト全通過 + DB 状態確認。

**コミット可能ポイント**: `feat: implement LINE OAuth/OIDC login with JWT session`

### Step 8: ミドルウェア実装

`src/middleware.ts`:

```typescript
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value

  // 公開ルート・API auth ルートはスキップ
  if (isPublicRoute(pathname)) return NextResponse.next()

  // JWT 検証
  const user = token ? await verifyJWT(token) : null

  // 保護対象ルート
  if (isProtectedRoute(pathname)) {
    if (!user) return redirectTo('/auth/login', request)
    if (!user.phone_verified) return redirectTo('/auth/register', request)  // AC 1.4
    if (!user.company_id) return redirectTo('/auth/register', request)
    // ヘッダーにユーザー情報を埋め込み
    const headers = new Headers(request.headers)
    headers.set('x-user-id', user.user_id)
    headers.set('x-company-id', user.company_id)
    return NextResponse.next({ request: { headers } })
  }

  // 認証ルート（ログイン済みならダッシュボードへ）
  if (isAuthRoute(pathname) && user?.phone_verified && user?.company_id) {
    return redirectTo('/dashboard', request)
  }

  return NextResponse.next()
}
```

**検証**: 以下のシナリオを手動またはテストで確認
- 未認証で /dashboard → /auth/login へリダイレクト
- phone_verified=false で /dashboard → /auth/register へリダイレクト
- company_id=NULL で /dashboard → /auth/register へリダイレクト
- 認証済み + phone_verified + company_id で /auth/login → /dashboard へリダイレクト
- /api/auth/* は認証チェックをスキップ

### Step 9: LINE Login チャネル設定手順の文書化

LINE Developers Console でのチャネル作成手順（実際の作成はユーザーが手動実施）:

1. LINE Developers Console (https://developers.line.biz/) にログイン
2. プロバイダー作成（または既存プロバイダー選択）
3. 「LINE Login」チャネル作成
4. チャネル基本設定:
   - アプリタイプ: Web app
   - Callback URL: `http://localhost:3000/api/auth/line/callback`（開発環境）
5. 「OpenID Connect」の「メールアドレス取得権限」は不要（scope=profile openid のみ）
6. Channel ID と Channel Secret を `.env.local` に設定:
   ```
   LINE_CHANNEL_ID=<Channel ID>
   LINE_CHANNEL_SECRET=<Channel Secret>
   LINE_CALLBACK_URL=http://localhost:3000/api/auth/line/callback
   ```
7. 公開設定: 開発中は「非公開」のまま（自分のアカウントでテスト可能）

### Step 10: 最終検証

```bash
npm run verify   # lint + type-check + test
npm run build    # ビルド成功確認
```

**コミット**: `feat: add middleware for route protection with auth checks`

---

## エラーハンドリング

| エラーケース | 対応 |
|-------------|------|
| レート制限超過 | 429 Too Many Requests |
| LINE 認可コールバックで state 不一致 | state/nonce cookie 削除 + 400 Bad Request |
| LINE 認可コールバックで error パラメータ | `/auth/login?error=line_denied` にリダイレクト |
| id_token の nonce 不一致 | ログ出力 + `/auth/login?error=oidc_nonce_mismatch` にリダイレクト |
| id_token の署名検証失敗 | ログ出力 + `/auth/login?error=oidc_verification_failed` にリダイレクト |
| LINE トークン交換失敗（4xx） | ログ出力 + `/auth/login?error=line_auth_failed` にリダイレクト |
| LINE API サーバーエラー（5xx） | 3回リトライ後、ログ出力 + `/auth/login?error=line_server_error` にリダイレクト |
| LINE プロフィール取得失敗 | 3回リトライ後、ログ出力 + `/auth/login?error=line_profile_failed` にリダイレクト |
| DB ユーザー UPSERT 失敗 | 500 Internal Server Error + 詳細ログ出力（エラーメッセージ、line_user_id） |
| JWT 検証失敗（期限切れ/改ざん） | cookie 削除 + 未認証として処理（ログレベル: warn） |
| 環境変数未設定 | API Route 内でチェック、未設定なら 500 + エラーログ |

**ログ方針**: エラーログには原因の詳細（エラーメッセージ、HTTP ステータス、対象 line_user_id 等）を含める。
ただし、アクセストークンや Channel Secret 等のシークレット情報はログに含めない。

---

## セキュリティ考慮事項

1. **CSRF 防止**: `state` パラメータを httpOnly cookie に保存し、コールバックで検証
2. **OIDC nonce**: リプレイ攻撃防止。認可リクエストに含め、id_token で検証
3. **id_token 署名検証**: LINE Channel Secret で HMAC 検証し、改ざんを検知
4. **httpOnly cookie**: JWT を JavaScript からアクセス不可にする
5. **Secure フラグ**: 本番環境（`NODE_ENV=production`）では HTTPS 通信のみで cookie 送信
6. **SameSite=Lax**: state/nonce/session cookie すべてに設定
7. **JWT シークレット**: `JWT_SECRET` は十分な長さ（最低 32 文字）のランダム文字列
8. **LINE Channel Secret**: サーバーサイドのみで使用、`NEXT_PUBLIC_` プレフィックスは付けない
9. **アクセストークン非保存**: LINE アクセストークンは DB に保存せず、コールバック処理内でのみ使用
10. **入力バリデーション**: コールバックの `code`, `state` パラメータの存在・型チェック
11. **レート制限**: 認証エンドポイントへのブルートフォース攻撃防止
12. **redirect_uri 検証**: 環境変数 `LINE_CALLBACK_URL` と厳密一致させ、オープンリダイレクトを防止

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| JWT 生成・検証 | 正常系、期限切れ、改ざん、ペイロード全フィールド復元 |
| LINE 認可 URL 構築 | パラメータの正確性（client_id, redirect_uri, scope, state, **nonce**） |
| LINE トークン交換 | fetch モック、Content-Type 検証、正常応答、エラー応答 |
| id_token 検証 | 署名検証、iss/aud/exp/nonce 検証、各不一致パターン |
| LINE プロフィール取得 | fetch モック、正常応答、pictureUrl 未設定時 |
| fetchWithRetry | 5xx リトライ（3回）、4xx リトライなし、バックオフ間隔 |
| レート制限 | 制限内通過、制限超過ブロック、時間経過リセット |

### 統合テスト（Vitest + Supabase ローカル）

| テスト | 検証内容 |
|--------|---------|
| LINE コールバック（新規ユーザー） | UPSERT INSERT、phone_number=NULL、phone_verified=false |
| LINE コールバック（既存ユーザー） | UPSERT UPDATE、display_name/avatar_url 更新確認 |
| CSRF 検証 | state 不一致で 400、cookie 削除確認 |
| OIDC nonce 検証 | nonce 不一致でエラーリダイレクト |
| ログアウト | cookie 削除の確認 |
| レート制限統合 | 11回連続アクセスで 429 |

### 手動検証（LINE チャネル設定後）

1. ブラウザで `/api/auth/line/login` → LINE 認証画面に遷移確認
2. LINE で認証 → コールバック → ユーザー作成 → `/auth/register` へリダイレクト（phone_verified=false）
3. DB で users レコード確認（line_user_id, display_name, avatar_url, phone_number=NULL）
4. 再度ログイン → 既存ユーザーとして display_name/avatar_url 更新確認
5. ログアウト → cookie 削除 → 保護ルートで `/auth/login` へリダイレクト
6. 未認証で `/dashboard` アクセス → `/auth/login` へリダイレクト確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| phone_number NOT NULL 除去が design.md 逸脱と判断される | 最小限の変更（1 行の ALTER TABLE）。SMS 認証完了後は必ず phone_number が設定される。UNIQUE 制約は維持。ユーザー承認を未決事項に記載 |
| LINE Login チャネル未作成で開発不可 | チャネル作成手順を文書化。テストは LINE API モックで実行 |
| LINE id_token の署名方式変更 | 現在は Channel Secret による HMAC。LINE が JWK 方式に移行した場合は jose の JWK 検証に切り替え |
| JWT シークレット漏洩 | 環境変数管理。.env.local は gitignore 済み |
| LINE API 仕様変更 | LINE Login v2.1 API は安定版。型定義で変更を検知 |
| インメモリレート制限の限界 | サーバー再起動でリセット。マルチインスタンス環境では効かない。本番では Vercel Edge or Redis 推奨 |

**ロールバック**: 個別コミットのため `git revert` で戻せる。マイグレーションも `ALTER TABLE users ALTER COLUMN phone_number SET NOT NULL;` で戻せる（NULL データがある場合はデータ処理が先に必要）。

---

## 見送った案

### 案 A: ユーザー作成を SMS 認証完了後まで延期する
LINE コールバック時にはユーザーレコードを作成せず、LINE 情報を JWT に一時保存。

**見送り理由**: design.md の AuthService が `handleLineCallback` で「ユーザー作成/ログイン」を
明示的に定義しているため、コールバック時の作成が正しい解釈。また、一時 JWT の管理が複雑化する。

### 案 B: phone_number にプレースホルダ値を設定する
新規ユーザー作成時に `phone_number = 'PENDING_' + UUID` のようなプレースホルダを設定。

**見送り理由**: UNIQUE 制約は回避できるが、意味のないデータが DB に入る。
検索やバリデーションで誤動作の原因になる。NULL のほうがセマンティクスが正しい。

### 案 C: LIFF SDK を使用する
LINE 認証をクライアントサイドで行う LIFF SDK を利用する。

**見送り理由**: サーバーサイドの OAuth 2.0 フローのほうが安全（Channel Secret がクライアントに露出しない）。
design.md も REST API を認証方式として記載している。

### 案 D: nonce を使わず state のみで CSRF 防止
OpenID Connect の nonce を省略し、state パラメータのみで CSRF 防止する。

**見送り理由**: requirements.md AC 1.1 が「OAuth 2.0 / OpenID Connect」を明示。
OIDC 準拠には nonce によるリプレイ攻撃防止が必須。id_token の検証も OIDC のコア要件。

---

## 未決事項

1. **LINE Login チャネル作成**: ユーザーが LINE Developers Console で手動作成する必要がある。Step 9 の手順を参照。
2. **phone_number nullable 化**: design.md スキーマとの不整合。論理的には必要な変更だが、ユーザー承認が必要。
3. **LINE アカウント連携解除（Requirement 1.8）**: 本タスクスコープ外。別タスクとして起票を推奨。

---

## Codex レビュー結果（2026-03-12）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | OIDC nonce + id_token 検証が未実装（requirements.md AC 1.1 準拠） | Step 4 に nonce 生成、id_token 検証（iss/aud/exp/nonce）を追加 |
| 2 | LINE API リトライ（design.md エラーハンドリング方針）がない | `fetchWithRetry` を追加（3回、exponential backoff） |
| 3 | phone_verified=false で保護ルートをブロックする処理がない（AC 1.4） | ミドルウェアに phone_verified + company_id チェックを追加 |
| 4 | task.md の [x] マークと Draft Plan の不整合 | 冒頭に注記追加（[x] はテンプレート形式） |
| 5 | UPSERT vs SELECT→INSERT が曖昧 | `INSERT ON CONFLICT DO UPDATE` を明記 |
| 6 | Cookie 操作の NextResponse / cookies() の責務が曖昧 | セッションヘルパーセクションに責務分離を明記 |
| 7 | state cookie の SameSite/Secure 属性が未定義 | cookie 属性を明示的に定義 |
| 8 | Content-Type: application/x-www-form-urlencoded が未記載 | Step 4.3 に追記 |
| 9 | レート制限なし（Requirement 12） | rate-limit.ts を追加 |
| 10 | ログに原因詳細を含めるか曖昧 | エラーハンドリングセクションにログ方針を追記 |

---

## 実装 PR

_（実装後に記載）_
