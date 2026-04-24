# サブタスク4: ログインUI更新 + 統合テスト

**親Plan:** [docs/plans/2026-03-16_google-apple-auth.md](./2026-03-16_google-apple-auth.md)
**日付:** 2026-03-16
**タグ:** auth, ui, login, integration-test
**依存:** 旧サブタスク1（schema-core）を前提にした分割案。現行の依存関係は warning の参照先を優先すること。

---

> [!WARNING]
> この Plan は旧分割案。親Plan は統合検証を [2026-03-16_google-apple-auth-4_account-linking-tests.md](./2026-03-16_google-apple-auth-4_account-linking-tests.md) へ移したため、参照先を取り違えるな。

## 背景

Google/Apple認証のバックエンド実装後、ログインページにGoogle/Appleボタンを追加し、登録フローの調整を行う。最終的なクロスプロバイダ統合テストも実施する。

## 前提条件

- サブタスク1が完了していること（JWT型定義、ミドルウェア更新済み）
- サブタスク2, 3 が完了しているのが望ましいが、UIは先行して着手可能

---

## 実装ステップ

### Step 1: ログインページ更新

`src/app/(auth)/auth/login/page.tsx`:

既存のLINEログインボタンの下に、セパレータとGoogle/Appleボタンを追加。

```tsx
{/* 既存: LINEでログイン */}
<Link href="/api/auth/line/login" ...>
  LINEでログイン
</Link>

{/* セパレータ */}
<div className="relative my-6">
  <div className="absolute inset-0 flex items-center">
    <div className="w-full border-t border-stone-300" />
  </div>
  <div className="relative flex justify-center text-xs">
    <span className="bg-stone-50 px-4 text-stone-500">または</span>
  </div>
</div>

{/* Googleでログイン */}
<Link href="/api/auth/google/login"
  className="inline-flex w-full items-center justify-center gap-3 rounded-md
    border border-stone-300 bg-white px-6 py-3 text-base font-semibold
    text-stone-700 transition-colors hover:bg-stone-50"
  aria-label="Googleアカウントでログイン">
  <GoogleIcon /> {/* inline SVG: Google G ロゴ（24x24, 公式カラー4色） */}
  Googleでログイン
</Link>

{/* Apple でサインイン */}
<Link href="/api/auth/apple/login"
  className="inline-flex w-full items-center justify-center gap-3 rounded-md
    bg-black px-6 py-3 text-base font-semibold text-white
    transition-colors hover:bg-stone-800"
  aria-label="Appleアカウントでサインイン">
  <AppleIcon /> {/* inline SVG: Apple ロゴ（24x24, 白, HIG準拠） */}
  Appleでサインイン
</Link>
```

**デザイン方針**:
- LINE: 緑色（#06C755）背景 — 既存のまま、メインCTA
- Google: 白背景 + グレーボーダー — Google ブランドガイドライン準拠
- Apple: 黒背景 + 白テキスト — Apple Human Interface Guidelines 準拠
- ボタン間の余白は `space-y-3`
- レスポンシブ: `max-w-[400px]` はそのまま維持

**アイコン実装方針**:
- `GoogleIcon` / `AppleIcon` は inline SVG として `login/page.tsx` 内にローカル定義（共通コンポーネント化は不要、この画面でのみ使用）
- SVG には `aria-hidden="true"` を付与（テキストラベルがあるため装飾的）
- Google G ロゴ: 公式ブランドカラー4色（#4285F4, #34A853, #FBBC05, #EA4335）
- Apple ロゴ: 白色（黒背景上）

エラーメッセージの追加（コールバックAPI の `error` クエリパラメータと対応）:
```typescript
const ERROR_MESSAGES: Record<string, string> = {
  line_denied: 'LINEログインがキャンセルされました',
  line_auth_failed: '認証に失敗しました。再度お試しください',
  google_denied: 'Googleログインがキャンセルされました',
  google_auth_failed: 'Google認証に失敗しました。再度お試しください',
  apple_denied: 'Appleサインインがキャンセルされました',
  apple_auth_failed: 'Apple認証に失敗しました。再度お試しください',
}
// 未対応の error パラメータにはデフォルトメッセージを表示:
// 「認証に失敗しました。再度お試しください」
```

**コミットポイント**: `feat: add Google and Apple login buttons to auth page`

### Step 2: 登録フロー確認・調整

`src/app/(auth)/auth/register/page.tsx`:
- Google/Appleユーザーも既存のSMS認証→企業選択フローに入る
- `getCurrentUser()` はJWTからユーザー情報取得 → `auth_provider` が 'google' or 'apple' でも同じフロー
- 確認ポイント: `phone_verified=false` のGoogle/Appleユーザーが `/auth/register` でSMS認証フォームを正しく表示するか

基本的に変更不要のはず（ミドルウェアが `phone_verified` と `company_id` で制御）。

**確認手順**:
1. Google で新規登録 → JWT 発行 → `phone_verified=false` で `/auth/register` にリダイレクトされること
2. `/auth/register` で SMS 認証フォームが正しく表示されること
3. SMS 認証完了後に企業選択フローに進むこと
4. Apple で新規登録 → 同様のフロー確認

### Step 3: .env.example 更新

```
# Google OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback

# Apple Sign In
APPLE_CLIENT_ID=
APPLE_TEAM_ID=
APPLE_KEY_ID=
APPLE_PRIVATE_KEY=
APPLE_CALLBACK_URL=http://localhost:3000/api/auth/apple/callback
```

**コミットポイント**: `chore: add Google/Apple env vars to .env.example`

### Step 4: クロスプロバイダ統合テスト

`src/__tests__/integration/auth/cross-provider.test.ts`:

**テスト基盤**: 既存の `line-callback.test.ts` と同様に `@vitest-environment node` + `fetch` mock + `createAdminClient` mock で実装。RPC `upsert_social_user` のモック応答でアカウントリンクのロジックを検証する。

テストシナリオ:
1. **LINE→Google紐付け**: LINEでログイン済みユーザー（email設定済み）がGoogleで同一メールログイン → 同一ユーザーにgoogle_id紐付け
2. **LINE→Apple紐付け**: 同上、Appleで同一メールログイン
3. **Google→Apple紐付け**: Googleで作成されたユーザーがAppleでログイン
4. **別メール→別ユーザー**: 異なるメールでは紐付けされず新規ユーザー作成
5. **未検証メール→紐付け拒否**: email_verified=false の場合は紐付けしない

**コミットポイント**: `test: add cross-provider account linking integration tests`

### Step 5: 最終検証

```bash
npm run type-check
npm test
npm run build
```

全プロバイダでの手動テスト（Console設定後）:
- LINE → Google → Apple の順でログイン
- SMS認証フローの確認
- レスポンシブ表示確認（モバイル・デスクトップ）
- 各プロバイダのエラー表示確認（キャンセル/認証失敗/未マッピングエラー）
- Apple 2回目ログイン（email なし）でも正常にログインできること

---

## 推定ファイル数

変更: 3（login/page.tsx, .env.example, register確認）
新規テスト: 1（cross-provider.test.ts）
合計: 4ファイル

---

## codex-delegate レビュー結果（2026-03-16）

**Verdict**: NEEDS WORK → 修正済み

修正対応:
- `GoogleIcon` / `AppleIcon` の実装方針を明記（inline SVG、aria-hidden、ブランドカラー）
- エラーコードマッピングとデフォルトメッセージを追記
- Step 2 の確認手順を具体化（4ステップのシナリオ）
- Step 4 のテスト基盤（vitest + mock 方式）を明記
- 手動テストにエラー表示確認と Apple 2回目ログインを追加
