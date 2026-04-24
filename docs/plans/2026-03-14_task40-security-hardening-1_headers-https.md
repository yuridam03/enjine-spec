# Task 40-1: セキュリティヘッダー・HTTPS強制

**日付:** 2026-03-14
**タグ:** security, headers, https, csp, hsts
**ステータス:** 未着手
**親Plan:** docs/plans/2026-03-14_task40-security-hardening.md

---

## 背景 / 目的

Requirement 12 AC 1（全通信がHTTPS経由で行われる）を満たし、セキュリティヘッダーを設定してクリックジャッキング、MIME型混乱、XSS等の攻撃を防ぐ。

現状:
- Cookie設定は適切（httpOnly, secure, sameSite=lax）
- セキュリティヘッダーは一切未設定
- HSTS未設定
- CSP未設定

## 非ゴール

- WAF導入
- SSL証明書の管理（Vercelが自動処理）
- Cookie設定の変更（既に適切）
- CSP nonce対応（Next.jsの制約上、`unsafe-inline` が現時点では必要。将来課題）

## 関連する過去plan

- `2026-03-14_task40-security-hardening.md` — 親Plan
- `2026-03-12_phase1-foundation.md` — middleware.ts の構成

## 前提条件・制約

- デプロイ先: Vercel（HTTPS自動、サーバレス）
- Next.js App Router + middleware.ts（Edge Runtime）
- LINE OAuth state/nonceのCookie設定は変更しない
- 既存のmiddleware.tsの認証ロジックを壊さない

## 設計方針

### セキュリティヘッダー一覧

| ヘッダー | 値 | 目的 |
|---------|-----|------|
| Strict-Transport-Security | max-age=63072000; includeSubDomains | HTTPS強制（2年）。**preloadは付けない**（preload申請未実施のため） |
| Content-Security-Policy | 下記CSPポリシー参照 | XSS防止 |
| X-Content-Type-Options | nosniff | MIME型混乱防止 |
| X-Frame-Options | DENY | クリックジャッキング防止（CSP frame-ancestors と併用。レガシーブラウザ対応） |
| X-XSS-Protection | 0 | レガシーブラウザの誤動作防止（CSPで代替） |
| Referrer-Policy | strict-origin-when-cross-origin | リファラー制御 |
| Permissions-Policy | camera=(), microphone=(), geolocation=() | 機能制限 |

### CSPポリシー（初期案）

```
default-src 'self';
script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.line-scdn.net https://js.stripe.com;
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https://*.supabase.co;
font-src 'self';
connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.line.me https://access.line.me https://api.stripe.com;
frame-src 'self' https://js.stripe.com https://hooks.stripe.com;
frame-ancestors 'none';
base-uri 'self';
form-action 'self';
```

### `unsafe-inline` / `unsafe-eval` の受容基準

Next.js App Routerでは、以下の理由で `unsafe-inline` / `unsafe-eval` が現時点では必要：
- Next.jsがインラインスクリプトを生成する（`__NEXT_DATA__`, hydration用）
- `unsafe-eval` は `next/dynamic` や一部の最適化で使用
- Next.js公式のCSP nonce対応（`experimental.serverActions` nonce）は安定版ではない

**受容判断**: 他のCSPディレクティブ（`frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`等）でXSSの影響範囲を制限する。CSP無しよりは大幅に安全。将来Next.jsのnonce対応が安定したら移行する。

### 実装場所

**`next.config.ts` の `headers()` に統一する**（middleware.tsでは付与しない）。

理由:
- middleware.tsとnext.config.tsの二重管理を避ける
- next.config.tsのheadersはNext.js公式推奨
- 全ルートに一括適用できる
- APIルートのレスポンスにも適用される
- middleware.tsは認証ロジックに専念させる

### HTTPS強制

Vercelは自動でHTTPSリダイレクトを行うため、アプリケーション側での追加設定は不要。
HSTSヘッダーの設定のみで十分。

ローカル開発環境ではHTTPのままとし、HSTSは本番環境のみ適用する（`next.config.ts` の `headers()` 内で `process.env.NODE_ENV === 'production'` 条件分岐）。

## 実装ステップ

### Step 1: next.config.ts にセキュリティヘッダーを追加
- `headers()` 関数で全ルート（`/:path*`）に上記ヘッダーを設定
- HSTSは本番環境のみ（`process.env.NODE_ENV` で分岐）
- CSPは最初 `Content-Security-Policy-Report-Only` で導入
- CSP違反のログ出力先: ブラウザコンソール（初期段階ではレポートエンドポイント不要。本番化時に `/api/security/csp-report` を検討）

### Step 2: CSPの動作検証
- `npm run build && npm run start` で本番相当環境を起動（`npm run dev` は開発モード差異があるため不十分）
- ブラウザのDevToolsコンソールでCSP違反レポートを確認
- LINE Login フロー、Stripe Identity フロー、Supabase Realtime が動作するか検証
- 違反があればCSPポリシーを調整

### Step 3: CSPをReport-Onlyから本番モードに切り替え
- 違反がなければ `Content-Security-Policy` に変更
- テスト実行で既存機能に影響がないことを確認

### Step 4: CSRF保護の最終確認
- 以下のルート・機能を具体的に検証:
  - `/api/auth/line/callback`: stateパラメータとcookieの一致検証
  - `/api/auth/sms/send`, `/api/auth/sms/verify`: SameSite=Lax確認
  - `/api/admin/auth/login`: SameSite=Lax + 管理者JWT cookie確認
  - 全POST/PATCH API: httpOnly + SameSite=Lax のJWT cookieからのみ認証
- 検証方法: curlでCookieなしPOSTリクエストを送り、401が返ることを確認

### Step 5: テスト・セルフレビュー ★コミットポイント
- セキュリティヘッダーのレスポンス検証テスト作成
- `npm run verify` 通過確認
- diff読み

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|--------|------|
| CSPが厳しすぎてLINE/Stripe連携が壊れる | 中 | Report-Onlyで段階的導入。`npm run build && npm run start` で本番相当検証 |
| HSTSの設定ミスでHTTPアクセス不可 | 低 | preload除外。本番環境のみ適用。max-ageは段階的に延長可 |
| next.config.tsのheadersとmiddleware.tsの競合 | 低 | ヘッダーはnext.config.tsに統一。middlewareはヘッダー操作しない方針 |

**ロールバック**: next.config.tsの変更をrevertするだけ。
