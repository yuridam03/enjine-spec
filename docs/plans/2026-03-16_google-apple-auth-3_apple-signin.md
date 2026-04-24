# サブタスク3: Apple Sign In 実装

**親Plan:** [docs/plans/2026-03-16_google-apple-auth.md](./2026-03-16_google-apple-auth.md)
**日付:** 2026-03-16
**タグ:** auth, apple-signin, oidc, jwks, es256
**依存:** サブタスク1（provider-foundation）+ サブタスク2（social-common.ts）が前提

---

## 背景

サブタスク1の provider table 基盤とサブタスク2の共通ユーティリティを基に、Apple Sign Inによるログインフローを実装する。

## 前提条件

- サブタスク1, 2 が完了していること
- Apple Developer Program への加入が必要（未加入の場合ブロック）
- Apple Developer Console でのService ID・Key作成はユーザーが手動で行う

**ブロッカー**: Apple Developer Program 未加入の場合、本サブタスクは保留。Googleのみで先にリリース可能。

---

## 実装ステップ

### Step 1: Apple Sign In ユーティリティ ✅

`src/lib/auth/apple.ts`:

```typescript
// 環境変数ヘルパー
function getClientId(): string     // APPLE_CLIENT_ID (Service ID)
function getTeamId(): string       // APPLE_TEAM_ID
function getKeyId(): string        // APPLE_KEY_ID
function getPrivateKey(): string   // APPLE_PRIVATE_KEY (.p8の中身)
function getCallbackUrl(): string  // APPLE_CALLBACK_URL

// Client Secret 生成（JWT形式、ES256署名、動的生成）
export async function generateAppleClientSecret(): Promise<string>
// → jose の SignJWT で生成
// → alg: ES256, kid: KEY_ID
// → iss: TEAM_ID, aud: 'https://appleid.apple.com'
// → sub: CLIENT_ID (Service ID)
// → 有効期限: 6ヶ月

// 認可URL生成
export function generateAppleAuthUrl(state: string, nonce: string): string
// → https://appleid.apple.com/auth/authorize
// → scope=name email
// → response_type=code id_token
// → response_mode=form_post（Apple推奨）
// → nonce: **生の nonce 値をそのまま送信**（Apple が id_token 内で SHA-256 ハッシュ化して格納する）
// → 検証時: SHA-256(storedNonce) === id_token.nonce で比較

// トークン交換
export async function exchangeAppleCode(code: string): Promise<AppleTokenResponse>
// → POST https://appleid.apple.com/auth/token
// → Content-Type: application/x-www-form-urlencoded
// → Body: grant_type=authorization_code, code, client_id, client_secret（動的生成JWT）, redirect_uri
// → fetchWithRetry 使用

// id_token 検証（JWKS / RS256）
export async function verifyAppleIdToken(
  idToken: string, expectedNonce: string
): Promise<AppleIdTokenPayload>
// → createRemoteJWKSet('https://appleid.apple.com/auth/keys')
// → issuer: 'https://appleid.apple.com'
// → audience: APPLE_CLIENT_ID
// → nonce検証: SHA-256(expectedNonce) === id_token.nonce（Apple仕様: id_token 内は SHA-256 ハッシュ化済み）
// → clockTolerance: 30（秒）
// → aud: string | string[] 両方を許容（OIDC 準拠で配列の場合あり）

// 型定義
interface AppleTokenResponse {
  access_token: string; id_token: string;
  expires_in: number; token_type: string; refresh_token?: string
}
interface AppleIdTokenPayload {
  iss: string; sub: string; aud: string; exp: number; iat: number;
  nonce: string;  // SHA-256ハッシュ形式
  nonce_supported: boolean;
  email?: string;  // 初回のみ
  email_verified?: boolean | string;  // Apple は "true" (文字列) の場合あり
  is_private_email?: boolean | string;
}
// 初回のみ送信される user パラメータ
interface AppleUserInfo {
  name?: { firstName?: string; lastName?: string }
  email?: string
}
```

**テスト**: `src/__tests__/unit/auth/apple.test.ts`
- Client Secret JWT生成（ES256署名、iss=TEAM_ID, sub=CLIENT_ID）
- 認可URL構築（response_mode=form_post, nonce SHA-256化）
- id_token検証: 正常系、nonce SHA-256不一致、issuer不一致
- email_verified の `"true"` (文字列) 対応
- Private Email Relay の判定

**コミットポイント**: `feat: implement Apple Sign In utility with ES256 client secret`

### Step 2: Apple ログイン API ✅

`src/app/api/auth/apple/login/route.ts` (GET):
1. レート制限チェック
2. state = crypto.randomUUID(), nonce = crypto.randomUUID()
3. Apple 認可URL を構築（nonce は SHA-256ハッシュ化して送信）
4. NextResponse.redirect() で Apple へリダイレクト
5. `setOAuthCookies(response, state, nonce, 'apple')` で cookie 保存
   - Cookie 属性: `httpOnly: true`, `path: '/'`, `maxAge: 600`（10分）
   - **SameSite/Secure**: Apple の form_post は cross-site POST のため:
     - 本番: `sameSite: 'none'`, `secure: true`（必須）
     - 開発 (localhost): `sameSite: 'lax'`（localhost は same-site 扱い）
   - **nonce は生値（ハッシュ前）を保存**。認可URLには生値を送信し、Apple が id_token 内で SHA-256 化する

### Step 3: Apple コールバック API ✅

`src/app/api/auth/apple/callback/route.ts` (**POST** — Apple は form_post):

```
1. レート制限チェック（既存の `rateLimit` ユーティリティ）
2. request.formData() から code, state, id_token, error, user を取得
   ※ id_token は form_post で直接返るものを使用（トークン交換レスポンスの id_token ではない）
   ※ 理由: form_post の id_token はApple が署名済みで直接検証可能。トークン交換は認可コードの消費に使用
3. **error パラメータ時**: `clearOAuthCookies` → `/auth/login?error=apple_denied` にリダイレクト
4. state 検証（cookie照合。不一致/欠落 → cookie 削除 → `/auth/login?error=apple_auth_failed`）
5. nonce を cookie から取得（ハッシュ前の値）、`clearOAuthCookies` で cookie 削除
6. id_token 検証（nonce: SHA-256(storedNonce) === idToken.nonce）
7. user パラメータの解析（初回のみ存在。JSON文字列をパース。パース失敗時は無視して続行）
8. email 取得:
   a. id_token.email が存在する場合はそれを使用
   b. user パラメータの email がある場合はそれを使用（初回のみ）
   c. email_verified チェック（"true" 文字列にも対応: `String(v) === 'true'`）
9. admin client で upsert_social_user RPC:
   - p_provider: 'apple', p_provider_user_id: sub
   - p_email: verified email or null（**未検証メールでは紐付けしない**）
   - p_display_name: user.name.firstName + lastName（初回のみ、なければ'ユーザー'）
   - p_avatar_url: null（Apple はアバターを提供しない）
10. JWT 発行（auth_provider: 'apple', line_user_id: user.line_user_id ?? null）
11. リダイレクト（NextResponse.redirect, status 303 + JWT cookie設定）
```

**注意**: Apple の POST コールバックでは `NextResponse.redirect` を使う。ステータスコード303 (See Other) で GET リダイレクトに変換。

**テスト**: `src/__tests__/integration/auth/apple-callback.test.ts`
- 新規ユーザー作成（初回: email + name 取得）
- 既存ユーザーログイン（2回目: sub のみで識別）
- メール自動紐付け
- Private Email Relay アドレスの処理
- POST リクエスト（form_post）の正しいパース
- nonce SHA-256 検証
- `error` パラメータ返却時のリダイレクト
- `state` 不一致 / cookie 欠落時のエラーハンドリング
- `user` パラメータの JSON パース失敗時のフォールバック
- `aud` が配列で返るケースの検証

**コミットポイント**: `feat: implement Apple Sign In login and callback routes`

### Step 4: Apple Developer Console 設定手順文書化

手順:
1. Apple Developer Console → Certificates, Identifiers & Profiles
2. Identifiers → App IDs → 既存アプリのSign In with Apple を有効化
3. Identifiers → Services IDs → 新規作成（例: com.example.enjine.web）
4. Sign In with Apple → Configure → Domains: localhost, Return URLs: callback URL
5. Keys → 新規作成 → Sign In with Apple を有効化 → .p8 ファイルをダウンロード
6. `.env.local` に設定（APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY）

### Step 5: 最終検証 ✅

`npm run type-check && npm test && npm run build`

---

## 推定ファイル数

新規: 3（apple.ts, login/route.ts, callback/route.ts）+ テスト2
合計: 5ファイル

---

## codex-delegate レビュー結果（2026-03-16）

**Verdict**: NEEDS WORK → 修正済み

修正対応:
- form_post の `error`/`error_description` ハンドリング（Step 3 の分岐追加）
- Cookie 属性を具体化（httpOnly, path, maxAge, SameSite/Secure の環境別設定）
- id_token のソースを明確化（form_post の id_token を使用、理由を記載）
- トークン交換の HTTP 要件（Content-Type, grant_type）を明記
- nonce ハンドリングの明確化（生値を送信、Apple が SHA-256 化、検証時にハッシュ比較）
- `aud` 配列対応、`user` パラメータ JSON パース失敗のフォールバック追加
- state 不一致/cookie 欠落時の UX（エラーリダイレクト）を明記
- テスト項目にエッジケースを追加

---

## 実装結果（2026-03-17）

**ステータス**: 完了

### 成果物
- `src/lib/auth/apple.ts` — Apple Sign In ユーティリティ（ES256 client secret, JWKS, SHA-256 nonce）
- `src/app/api/auth/apple/login/route.ts` — GET ログインルート
- `src/app/api/auth/apple/callback/route.ts` — POST コールバック（form_post）
- `src/lib/auth/social-common.ts` — Apple用 SameSite=None cookie対応
- `src/__tests__/unit/auth/apple.test.ts` — 20 unit tests
- `src/__tests__/integration/auth/apple-callback.test.ts` — 9 integration tests

### セルフレビューで発見・修正した問題
- SameSite=Lax はクロスサイトPOSTでcookieが送信されない → Apple は全環境で SameSite=None + Secure=true に修正

### テスト結果
- 全2108テスト通過（新規29テスト含む）
- lint / type-check / build 通過

### 残課題
- `.env.example` にApple環境変数を追加（hookでブロック、手動編集が必要）
- Step 4 (Apple Developer Console設定手順) は運用ドキュメントとして別途作成
- codex-delegate レビューはOpenAI使用量制限により実行不可。セルフレビューで代替
