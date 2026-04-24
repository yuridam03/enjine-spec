# サブタスク2: Google OAuth 実装

**親Plan:** [docs/plans/2026-03-16_google-apple-auth.md](./2026-03-16_google-apple-auth.md)
**日付:** 2026-03-16
**タグ:** auth, google-oauth, oidc, jwks
**依存:** サブタスク1（provider-foundation）完了が前提

---

## 背景

サブタスク1で整備した provider table 基盤・JWT型定義を基に、Google OAuth 2.0 / OIDCによるログインフローを実装する。

## 前提条件

- サブタスク1のマイグレーション・型定義更新が完了していること
- Google Cloud Console でのOAuthクレデンシャル作成はユーザーが手動で行う（手順を文書化）
- `jose` ライブラリの `createRemoteJWKSet` を使用（追加パッケージ不要）

---

## 実装ステップ

### Step 1: 共通ユーティリティ

`src/lib/auth/social-common.ts`:
- `fetchWithRetry` を `src/lib/auth/line.ts` から **名前付きインポート** して再エクスポート（`export { fetchWithRetry } from './line'` 形式。循環参照を避けるため、将来的に `fetchWithRetry` を `social-common.ts` に移動して `line.ts` 側が `social-common.ts` から import する形にリファクタリングしてもよい）
- `generateStateAndNonce()`: state + nonce 生成（`crypto.randomUUID()`）
- `setOAuthCookies(response, state, nonce, provider)`: state/nonce cookie 設定
  - Cookie属性: `httpOnly: true`, `secure: process.env.NODE_ENV === 'production'`, `sameSite: 'lax'`, `path: '/'`, `maxAge: 600`（10分）
  - Cookie名: `{provider}_oauth_state`, `{provider}_oauth_nonce`
- `clearOAuthCookies(response, provider)`: state/nonce cookie を削除（成功時・失敗時の両方で呼ぶ）
- `validateOAuthState(request, provider)`: state 検証 + nonce 取得。不一致時は例外

**コミットポイント**: `feat: add social auth common utilities`

### Step 2: Google OAuth ユーティリティ

`src/lib/auth/google.ts`:

```typescript
// 環境変数ヘルパー
function getClientId(): string   // GOOGLE_CLIENT_ID
function getClientSecret(): string  // GOOGLE_CLIENT_SECRET
function getCallbackUrl(): string   // GOOGLE_CALLBACK_URL

// 認可URL生成
export function generateGoogleAuthUrl(state: string, nonce: string): string
// → https://accounts.google.com/o/oauth2/v2/auth
// → scope=openid email profile
// → response_type=code, nonce含む
// ※ PKCE (S256) は採用しない。server-side flow（client_secret使用）のためPKCEのメリットが薄い。
//   将来 SPA 化する場合は再検討する。

// トークン交換
export async function exchangeGoogleCode(code: string): Promise<GoogleTokenResponse>
// → POST https://oauth2.googleapis.com/token
// → Content-Type: application/x-www-form-urlencoded
// → Body: grant_type=authorization_code, code, client_id, client_secret, redirect_uri
// → fetchWithRetry 使用

// id_token 検証（JWKS / RS256）
export async function verifyGoogleIdToken(
  idToken: string, expectedNonce: string
): Promise<GoogleIdTokenPayload>
// → createRemoteJWKSet('https://www.googleapis.com/oauth2/v3/certs')
// → issuer: ['https://accounts.google.com', 'accounts.google.com']（両パターンを許容）
// → audience: GOOGLE_CLIENT_ID
// → nonce 検証（id_token に nonce がない/空の場合は拒否）
// → clockTolerance: 30（秒）— サーバー間の時刻ズレ許容

// 型定義
interface GoogleTokenResponse {
  access_token: string; id_token: string; expires_in: number;
  token_type: string; scope: string; refresh_token?: string
}
interface GoogleIdTokenPayload {
  iss: string; sub: string; aud: string; exp: number; iat: number;
  nonce: string; email: string; email_verified: boolean;
  name?: string; picture?: string
}
```

**テスト**: `src/__tests__/unit/auth/google.test.ts`
- 認可URL構築（パラメータ検証: client_id, redirect_uri, scope, state, nonce）
- トークン交換: Content-Type検証、正常応答、エラー応答
- id_token検証: 正常系、issuer不一致、audience不一致、nonce不一致、期限切れ

**コミットポイント**: `feat: implement Google OAuth utility with JWKS verification`

### Step 3: Google ログイン API

`src/app/api/auth/google/login/route.ts` (GET):
1. レート制限チェック（既存の `rateLimit` ユーティリティを使用。超過時は 429 レスポンス）
2. state = crypto.randomUUID(), nonce = crypto.randomUUID()
3. Google 認可URL を構築
4. NextResponse.redirect() で Google へリダイレクト
5. `setOAuthCookies(response, state, nonce, 'google')` で cookie 設定

### Step 4: Google コールバック API

`src/app/api/auth/google/callback/route.ts` (GET):
1. レート制限チェック（既存の `rateLimit` ユーティリティ）
2. query params から code, state, error を取得
3. **error パラメータ時**: `clearOAuthCookies` で cookie 削除 → `/auth/login?error=google_denied` にリダイレクト
4. state 検証（cookie 照合、不一致 → cookie 削除 → 400）
5. nonce を cookie から取得、`clearOAuthCookies` で cookie 削除
6. Google API でトークン交換
7. id_token 検証（nonce 照合。email が返らない場合は `p_email=null` で続行）
8. admin client で `upsert_social_user` RPC 呼び出し:
   - p_provider: 'google', p_provider_user_id: sub
   - p_email: email_verified ? email : null（**未検証メールでは紐付けしない**）
   - p_display_name: name, p_avatar_url: picture
9. JWT 発行（auth_provider: 'google', line_user_id: user.line_user_id ?? null）
10. リダイレクト（phone_verified/company_id に応じて /auth/register or /dashboard）

**テスト**: `src/__tests__/integration/auth/google-callback.test.ts`
- 新規ユーザー作成、既存ユーザーログイン、メール自動紐付け
- 未検証メールでの紐付け拒否
- state/nonce不一致エラー、Google APIエラー時のリトライ

**コミットポイント**: `feat: implement Google OAuth login and callback routes`

### Step 5: Google Cloud Console 設定手順文書化

手順をPlan内に記載:
1. Google Cloud Console → プロジェクト選択/作成
2. APIs & Services → OAuth consent screen → External
3. Credentials → Create OAuth 2.0 Client IDs → Web application
4. Authorized redirect URIs: `http://localhost:3000/api/auth/google/callback`
5. `.env.local` に `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` を設定

### Step 6: 最終検証

`npm run type-check && npm test && npm run build`

---

## 推定ファイル数

新規: 4（google.ts, social-common.ts, login/route.ts, callback/route.ts）+ テスト2
合計: 6ファイル

---

## codex-delegate レビュー結果（2026-03-16）

**Verdict**: NEEDS WORK → 修正済み

修正対応:
- PKCE 不採用の方針決定と理由を明記（server-side flow のため不要）
- Cookie 属性（httpOnly, secure, sameSite, path, maxAge）を具体化。`clearOAuthCookies` 関数を追加
- Google issuer の両パターン（`https://accounts.google.com` / `accounts.google.com`）許容を明記
- `clockTolerance: 30` を追記
- トークン交換パラメータ（grant_type, redirect_uri）を明記
- `fetchWithRetry` の re-export 方式を具体化（循環参照回避の方針含む）
- レート制限の実装元（既存 `rateLimit` ユーティリティ）を明記
- error 時の cookie 削除、email 欠落時のフォールバックを追記
