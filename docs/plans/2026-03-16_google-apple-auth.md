# Google OAuth・Apple ID 認証の追加

**日付:** 2026-03-16
**タグ:** auth, google-oauth, apple-signin, social-login, account-linking
**ステータス:** Draft

---

## 背景 / 目的

現在、建設円陣アプリの認証はLINE OAuth + SMS認証のみ。Google OAuthおよびApple IDによるソーシャルログインを追加し、ユーザーの認証手段を拡充する。既存ユーザーとのアカウント紐付け（同一メールアドレスによる統合）も考慮する。

**注意**: requirements.md では「認証はLINEアカウント + SMS認証を利用する」と定義されている。Google OAuth・Apple ID認証の追加はrequirements.mdの範囲外であり、プロダクトオーナーによる要件拡張の承認済みを前提とする。

## 非ゴール（今回やらないこと）

- LINE認証の廃止・変更（既存フローはそのまま維持）
- SMS認証フローの変更（全プロバイダ共通で引き続きSMS認証必須）
- メールアドレス/パスワードによるローカル認証
- 管理者認証（admin_users）への影響（変更なし）
- SNS連携解除UI（設定画面でのプロバイダ解除は別タスクで検討）
- Apple Developer Program のアカウント作成・設定（手動作業、手順のみ文書化）
- Google Cloud Console の設定（手動作業、手順のみ文書化）
- X(Twitter)、Facebook等の追加プロバイダ対応

## 関連する過去 plan

- [2026-03-12_line-login.md](./2026-03-12_line-login.md) — LINE OAuth/OIDC実装。JWT設計・ミドルウェア・セッション管理の基盤。`upsert_line_user` RPC、`users.line_user_id UNIQUE NOT NULL` 制約
- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md) — DB・RLS・型定義の基盤。Supabase Auth不使用の方針確定
- [2026-03-13_task5-sms-auth.md](./2026-03-13_task5-sms-auth.md) — SMS認証フロー（電話番号検証はプロバイダ共通で必要）
- [2026-03-13_task7-initial-registration-flow.md](./2026-03-13_task7-initial-registration-flow.md) — 初回登録フロー（SMS認証 → 企業選択）

## 前提条件・制約

### 技術制約
- Supabase Auth は使わない（Phase 1 planで確定済み）。カスタムJWT認証を継続
- JWT ライブラリは `jose` を継続使用（RS256/JWKS対応済み）
- 追加パッケージは最小限（Google/Appleの公式SDKは不要、REST API + `jose` で直接実装）
- SMS認証はプロバイダに関係なく全ユーザーに必須（requirements.md AC 1.2, 1.4）

### DB 現状の重要制約
- `users.line_user_id TEXT UNIQUE NOT NULL` — 全ユーザーにLINE IDが必須 → nullable化が必要
- `users.email` カラムは未整備 → email ベースの自動リンクには追加が必要
- 認証プロバイダ追加は `users` 直カラム増設ではなく、`user_auth_providers` テーブルで管理する方針に更新済み
- `users.phone_number TEXT UNIQUE` — 電話番号ベースの重複防止（AC 1.12）はSMS認証で担保済み
- LINE通知（`LINE Messaging API`）が `users.line_user_id` を参照 → カラム自体は残す（NULL時はnullガード済み）
- Prefixed ID 規約に従う（`usr_` 等、既存規約を踏襲）

### 外部サービス制約
- **Google OAuth**: Google Cloud Console でプロジェクト作成・OAuth同意画面設定が必要（ユーザー手動）
- **Apple Sign In**: Apple Developer Program（有料）加入が必要。Service ID、Key作成が必要（ユーザー手動）
- **Apple固有**: メールアドレスはPrivate Email Relay（`@privaterelay.appleid.com`）の場合がある。初回サインイン時のみemail提供

### 要件制約
- requirements.md: 「認証はLINEアカウント + SMS認証を利用する」→ Google/AppleはLINE以外の追加手段
- SMS認証の必須性は変わらない（AC 1.2: 初回登録時にSMS認証必須）
- 同一電話番号での重複登録はできない（AC 1.12）

---

## 設計方針

### 採用案: `user_auth_providers` テーブルを新設してプロバイダ情報を正規化する

`users` はアプリ利用者の主体情報、`user_auth_providers` は認証手段の識別子・メール・プロフィール同期情報を保持する。`users.line_user_id` は LINE 通知との後方互換のため残しつつ nullable 化し、Google / Apple の識別子は `user_auth_providers` に集約する。

```sql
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
  UNIQUE (provider, provider_user_id)
);

ALTER TABLE users ALTER COLUMN line_user_id DROP NOT NULL;
ALTER TABLE users ADD COLUMN email TEXT;
CREATE INDEX idx_user_auth_providers_user_id ON user_auth_providers(user_id);
CREATE INDEX idx_user_auth_providers_email
  ON user_auth_providers(email) WHERE email IS NOT NULL;
```

**選択理由**:
1. `MEMORY.md` の確定判断どおり、認証手段の追加先を `user_auth_providers` に一本化できる
2. LINE / Google / Apple を同じ account linking ルールで扱え、後続プロバイダ追加にも耐える
3. `UNIQUE(provider, provider_user_id)` で 1 プロバイダ ID = 1 ユーザーを保証できる
4. LINE 既存データを移行しても `users.line_user_id` を残せるため、通知や JWT の後方互換を維持しやすい
5. `upsert_social_user` RPC にアカウント解決を閉じ込めやすく、コールバックごとの差分実装を減らせる

### 見送った案

#### 案 A: `users` テーブルへ `google_id` / `apple_id` を直接追加
```sql
ALTER TABLE users ADD COLUMN google_id TEXT UNIQUE;
ALTER TABLE users ADD COLUMN apple_id TEXT UNIQUE;
```
**見送り理由**: `MEMORY.md` の確定判断と矛盾する。LINE だけ別管理のまま Google / Apple だけ直カラムで増やすと account linking の責務が分裂し、サブPlan 1 の provider migration と整合しない。

#### 案 B: NextAuth.js / Auth.js を導入
**見送り理由**: 既存のカスタム認証基盤（JWT + `jose` + Supabase直接操作）との統合が困難。NextAuthのDBアダプタはSupabaseのRLS設計と衝突。大幅リファクタリングが必要。

#### 案 C: Supabase Auth への移行
**見送り理由**: Phase 1で「カスタム認証」を採用済み。移行コストが非常に大きく、RLSヘルパー関数・JWT設計・ミドルウェアの全面書き換えが必要。

---

### 認証フロー: Google OAuth 2.0 / OIDC

```
[ユーザー] → /api/auth/google/login → [Google 認証画面]
                                              ↓ 認可コード + state
[Google] → /api/auth/google/callback → state 検証（CSRF防止）
                                      → トークン交換（POST https://oauth2.googleapis.com/token）
                                      → id_token 検証（Google JWKS: RS256）
                                      → ユーザー情報取得（sub, email, name, picture）
                                      → アカウント解決（後述）
                                      → JWT 発行（httpOnly cookie）
                                      → リダイレクト
```

**Google OIDC の特徴**:
- `id_token` は RS256 で署名（LINEのHS256とは異なる）
- Google の公開鍵は JWKS エンドポイント (`https://www.googleapis.com/oauth2/v3/certs`) から取得
- `jose` の `createRemoteJWKSet` で自動取得・内部キャッシュ
- `scope=openid email profile` で verified email + プロフィールを取得
- `email_verified` クレームでメール検証状態を確認可能
- 認可URL: `https://accounts.google.com/o/oauth2/v2/auth`
- issuer: `https://accounts.google.com`

### 認証フロー: Apple Sign In

```
[ユーザー] → /api/auth/apple/login → [Apple サインイン画面]
                                            ↓ 認可コード + id_token + user (初回のみ) via POST
[Apple] → /api/auth/apple/callback (POST) → state 検証
                                           → client_secret 生成（JWT形式、ES256動的署名）
                                           → 認可コードでトークン交換（POST https://appleid.apple.com/auth/token）
                                           → id_token 検証（Apple JWKS: RS256）
                                           → ユーザー情報取得（sub, email）
                                           → アカウント解決
                                           → JWT 発行
                                           → リダイレクト
```

**Apple Sign In の特徴**:
- コールバックは **POST**（`response_mode=form_post`、Apple推奨）
- `id_token` は RS256 で署名
- Apple の公開鍵は JWKS エンドポイント (`https://appleid.apple.com/auth/keys`) から取得
- **email は初回サインイン時のみ提供**（2回目以降は `sub` のみ）→ 初回で必ず `users.email` に保存
- Private Email Relay（`@privaterelay.appleid.com`）の可能性あり
- Client Secret は JWT 形式で動的生成: Team ID + Key ID + Private Key (.p8) → ES256署名、有効期限6ヶ月
- Apple の nonce は SHA-256 ハッシュして id_token に格納される仕様 → 検証時にハッシュ比較が必要
- Apple の `email_verified` は文字列 `"true"` を返す場合がある → `boolean | string` で型定義

### アカウント解決ロジック（Google/Apple 共通）

```
コールバック時:
1. user_auth_providers で (provider, provider_user_id) を検索
   → ヒット → そのユーザーでログイン（display_name, avatar_url を更新）

2. プロバイダから取得した email が email_verified=true の場合:
   a. users.email または user_auth_providers.email で既存ユーザーを検索
      → ヒット → user_auth_providers に新しい provider レコードを追加（自動アカウント統合）
      → ログイン
   b. ヒットなし → ステップ3へ

3. 新規ユーザー作成
   - line_user_id = NULL
   - email = プロバイダの verified email
   - display_name = プロバイダの name（Apple初回のみ）
   - avatar_url = プロバイダの picture（Google のみ、Apple はアバターなし）
   - phone_verified = false, role = 'member', company_id = NULL
   - user_auth_providers に provider / provider_user_id / email / profile を追加
```

**セキュリティ考慮**:
- メールによる自動紐付けは `email_verified=true` の場合のみ。未検証メールでは紐付けしない
- Apple Private Email Relay (`@privaterelay.appleid.com`) は実メールと一致しない → sub ベースの識別が主
- 1つのプロバイダIDは1ユーザーにのみ紐付く（UNIQUE制約）
- 新規ユーザー作成 + プロバイダID設定は単一RPC関数（DB側トランザクション）で保証

### JWT ペイロード変更

```typescript
interface JWTPayload {
  user_id: string
  company_id: string | null
  auth_provider: 'line' | 'google' | 'apple'  // 新規: ログイン元プロバイダ
  line_user_id: string | null  // nullable に変更（Google/Appleユーザーは null）
  role: 'admin' | 'member'
  phone_verified: boolean
  phone_verified_at: number | null
  iat: number
  exp: number
}
```

**後方互換性**: 既存の LINE ログインで発行された JWT には `auth_provider` フィールドがない。JWT 消費側（ミドルウェア等）で `auth_provider` が未定義の場合は `'line'` とみなすフォールバックを入れる。これにより既存セッション（7日有効期限内）が即時無効化されることを防ぐ。

### ミドルウェア変更

現行ミドルウェアは `user_id`, `phone_verified`, `company_id` のみ参照しており、`line_user_id` には依存していない。変更は最小限:
- `/api/auth/google/*`, `/api/auth/apple/*` を公開ルート（`isPublicRoute`）に追加

### 環境変数（追加分）

```
# Google OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback

# Apple Sign In
APPLE_CLIENT_ID=          # Service ID（例: com.example.enjine）
APPLE_TEAM_ID=            # Apple Developer Team ID
APPLE_KEY_ID=             # Sign In with Apple Key ID
APPLE_PRIVATE_KEY=        # .p8 ファイルの中身（改行を \n に変換）
APPLE_CALLBACK_URL=http://localhost:3000/api/auth/apple/callback
```

---

## 影響範囲

### DB マイグレーション
| 変更 | 内容 |
|------|------|
| `users.line_user_id` | `NOT NULL` 制約を除去（UNIQUE は維持） |
| `users.email` | `TEXT` カラム追加（自動リンクの正規化に利用） |
| `user_auth_providers` | 新規テーブル追加（provider, provider_user_id, email, display_name, avatar_url） |
| `既存LINEデータ移行` | `users.line_user_id` から provider=`line` のレコードを投入 |
| `upsert_line_user` 関数 | provider table へ寄せるため更新対象 |
| 新規RPC関数 | `upsert_social_user`（Google/Apple共通） |

### 新規作成ファイル（推定12+ファイル）
| ファイル | 目的 |
|---------|------|
| `supabase/migrations/XXXXXX_create_user_auth_providers.sql` | provider table 作成 + LINE データ移行 + `line_user_id` nullable 化 |
| `supabase/migrations/XXXXXX_create_upsert_social_user.sql` | provider table ベースのアカウント解決 RPC |
| `src/lib/auth/google.ts` | Google OAuth/OIDC ユーティリティ |
| `src/lib/auth/apple.ts` | Apple Sign In ユーティリティ |
| `src/lib/auth/social-common.ts` | JWKS取得・fetchWithRetry共有・プロバイダ共通ヘルパー |
| `src/app/api/auth/google/login/route.ts` | Google ログイン開始 API |
| `src/app/api/auth/google/callback/route.ts` | Google コールバック API |
| `src/app/api/auth/apple/login/route.ts` | Apple ログイン開始 API |
| `src/app/api/auth/apple/callback/route.ts` | Apple コールバック API（POST） |
| テストファイル×4以上 | 単体・統合テスト |

### 変更ファイル
| ファイル | 変更内容 |
|---------|---------|
| `src/lib/auth/jwt.ts` | `JWTPayload` に `auth_provider` 追加、`line_user_id` nullable化 |
| `src/app/api/auth/line/callback/route.ts` | provider table 連携 + JWT発行時に `auth_provider: 'line'` を追加 |
| `src/middleware.ts` | 公開ルートに `/api/auth/google/*`, `/api/auth/apple/*` を追加 |
| `src/types/domain.ts` | `User.lineUserId` nullable化、`UserAuthProvider` 追加、`User.email` 追加 |
| `src/types/database.ts` | 自動生成更新（`supabase gen types`） |
| `src/app/(auth)/auth/login/page.tsx` | Google/Apple ログインボタン追加 |
| `src/app/api/auth/sms/verify/route.ts` | JWT再発行時の line_user_id nullable対応 |
| `src/app/api/auth/phone/change/route.ts` | JWT再発行時の line_user_id nullable対応 |
| `.env.example` | Google/Apple 環境変数追加 |

### RLS ポリシー影響
- `requesting_user_id()` は JWT の `user_id` クレームベースのため **変更不要**
- `line_user_id` を参照するRLSポリシーは **存在しない**（調査済み）
- `user_auth_providers` は認証系 service_role / admin client 経由を基本とし、一般ユーザーへ開放しない

### 既存 line_user_id 参照箇所（コード調査結果）
- `src/lib/auth/jwt.ts` — JWTPayload型定義 → nullable化
- `src/lib/auth/line.ts` — LINEプロバイダ専用。ただし provider table 移行後の read/write 境界は再点検が必要
- `src/app/api/auth/line/callback/route.ts` — provider table への移行対象。`auth_provider` 追加だけでは足りない
- `src/app/api/auth/sms/verify/route.ts` — JWT再発行時にline_user_id参照 → nullable対応
- `src/app/api/auth/phone/change/route.ts` — JWT再発行時にline_user_id参照 → nullable対応
- `src/lib/notifications/line-messaging.ts` — `line_user_id` nullガード **既に実装済み**
- テストファイル多数 — テストデータの型調整

---

## 実装ステップ

> **7ステップ以上 / 推定15+ファイル → サブタスクに分割**

## サブタスク分割

| # | サブPlan | 概要 | 状態 |
|---|---------|------|------|
| 1 | [docs/plans/2026-03-16_google-apple-auth-1_provider-foundation.md](./2026-03-16_google-apple-auth-1_provider-foundation.md) | provider table 作成 + LINE データ移行 + JWT/型定義更新 + 共通アカウント解決基盤 | 未着手 |
| 2 | [docs/plans/2026-03-16_google-apple-auth-2_google-oauth.md](./2026-03-16_google-apple-auth-2_google-oauth.md) | Google OAuth 実装（ライブラリ + APIルート + アカウント解決 + テスト） | 未着手 |
| 3 | [docs/plans/2026-03-16_google-apple-auth-3_apple-signin.md](./2026-03-16_google-apple-auth-3_apple-signin.md) | Apple Sign In 実装（ライブラリ + APIルート + テスト） | 未着手 |
| 4 | [docs/plans/2026-03-16_google-apple-auth-4_account-linking-tests.md](./2026-03-16_google-apple-auth-4_account-linking-tests.md) | クロスプロバイダー統合テスト + 回帰確認 + ドキュメント整備 | 未着手 |

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| `line_user_id` NOT NULL除去が既存クエリに影響 | 事前にgrepで全参照箇所を洗い出し済み（上記「既存line_user_id参照箇所」）。サブタスク1でnullable対応 |
| provider table 移行で既存 LINE ログインが壊れる | サブタスク1で既存 LINE データ移行、LINE callback 回帰テスト、`users.line_user_id` 後方互換維持をセットで行う |
| Apple が初回のみユーザー情報（email, name）を返す | 初回コールバックで必ず email を `users.email` / `user_auth_providers.email` に保存。2回目以降は provider record の `sub` で識別 |
| メールベースのアカウント紐付けで誤統合 | `email_verified=true` のプロバイダ情報のみで自動紐付け。未検証メールでは新規ユーザー作成 |
| Apple Private Email Relay でメール一致が効かない | provider record の `sub` による一致を最優先。メール一致は補助手段 |
| Google/Apple の JWKS 取得失敗 | `jose` の `createRemoteJWKSet` は内部キャッシュを持つ。取得失敗時はキャッシュから検証 |
| 既存JWTに `auth_provider` がない（後方互換性） | 消費側で未定義は `'line'` とフォールバック。既存セッション（7日有効期限）の即時無効化を防止 |
| JWT ペイロード変更で既存セッション無効化 | `line_user_id` の nullable 化は JWT 検証ロジック（HS256署名検証）に影響しない |
| Apple Developer Program 未加入 | サブタスク3はGoogle完了後に着手。Googleのみでも単体で価値がある |
| Apple nonce がSHA-256ハッシュ形式 | id_token検証時にnonce→SHA-256→比較のフローで対応 |
| Apple form_post で SameSite=Lax cookie が送信されない | Apple用の state/nonce cookie は `SameSite=None; Secure` に設定。開発環境（localhost）では same-site 扱いのため `SameSite=Lax` でも動作する |

**ロールバック**: 各サブタスクは独立コミット。`git revert` でサブタスク単位で戻せる。DB は `user_auth_providers` の削除、LINE 移行レコードの巻き戻し、`users.line_user_id` の `NOT NULL` 復旧可否確認を順に行う。

---

## テスト計画

### 単体テスト（Vitest）
- Google OAuth: 認可URL構築、トークン交換、id_token検証（JWKS/RS256）、プロフィール取得
- Apple Sign In: 認可URL構築、client_secret JWT生成（ES256）、id_token検証（JWKS/RS256）、nonce SHA-256処理
- JWT: `auth_provider` フィールドの正しい処理、後方互換フォールバック、`line_user_id` nullable
- アカウント解決: `(provider, provider_user_id)` 一致、email一致自動リンク、新規ユーザー作成、未検証メール紐付け拒否
- fetchWithRetry 共有化テスト

### 統合テスト（Vitest + Supabase ローカル）
- Google コールバック: 新規ユーザー作成、既存ユーザーログイン、メール一致自動リンク
- Apple コールバック: 同上 + 初回情報保存 + 2回目以降のsub識別 + Private Email Relay
- LINE コールバック: `auth_provider: 'line'` 追加後も既存動作が維持されること
- クロスプロバイダー: LINE→Google→Appleで同一ユーザーにリンク可能なこと
- SMS認証/電話番号変更: JWT再発行時のline_user_id nullable対応

### 手動検証（Console設定後）
- 各プロバイダの実際のOAuthフロー
- ログインUI のレスポンシブ表示（モバイル・デスクトップ）
- 既存LINEユーザーのログインが壊れていないこと
- Google/Appleで新規登録 → SMS認証必須フローの動作確認
- 同一メールのLINEユーザー + Googleログイン → 自動紐付け確認

---

## 未決事項

1. **requirements.md の更新**: Google/Apple認証の追加は要件拡張。AC 1.1 を更新するか、別途追補として記録するかはユーザー判断
2. **Google Cloud Console 設定**: OAuth同意画面の設定がユーザー手動作業として必要。手順は各サブPlanに文書化
3. **Apple Developer Program 加入状況**: 未確認。未加入の場合サブタスク3はブロック
4. **既存ユーザーのメールアドレス**: 現在 users テーブルに email カラムがない。Google/Apple 経由以外でのメール取得方法（プロフィール編集等）は別タスク
5. **LINE の email scope 追加**: 現在 `scope=profile openid` でemailは取得していない。アカウント統合を強化するなら `email` scopeの追加を検討（LINE Business ID アカウント + チャネル設定変更が必要）。本タスクスコープ外
6. **プロバイダ解除UI**: 設定画面でのプロバイダ紐付け解除は本タスクスコープ外。最後の認証手段を解除できないようガードが必要

---

## 実装PR

_（実装後に記載）_
