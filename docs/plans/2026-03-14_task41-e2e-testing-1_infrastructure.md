# Task 41-1: E2Eテスト基盤（インフラストラクチャ）

**親Plan**: docs/plans/2026-03-14_task41-e2e-testing.md

## 背景/目的

E2Eテストスイート全体で共有する基盤コードを整備する。
認証ヘルパー、データセットアップユーティリティ、Playwrightカスタムフィクスチャ、
外部サービスモック戦略を確立し、後続サブタスク（41-2〜41-5）が効率的にテストを書ける土台を作る。

## 非ゴール

- 個別テストケースの実装（41-2以降で実施）
- CI/CDパイプライン構築
- 外部サービスの実環境接続

## 前提条件・制約

- Playwright v1.58.2 インストール済み、`playwright.config.ts` 設定済み
- カスタムJWT認証（`enjine_session` cookie, `jose` ライブラリ）
- ローカル Supabase（port 54331）
- prefix ID形式（`cmp_`, `usr_`, `prj_` 等）
- シードデータ: 企業3社、ユーザー5名、案件2件、管理者1名

## 設計方針

### 0. テスト環境変数管理（`e2e/env.ts`）

テスト実行に必要な環境変数をロード・検証するモジュール。
`.env.local`（既存の開発環境設定）をベースに、テスト固有のオーバーライドを適用する。

**必須環境変数**:
- `JWT_SECRET` — ユーザーJWT署名キー（`src/lib/auth/jwt.ts` の `getSecret()` と同一）
- `ADMIN_JWT_SECRET` — 管理者JWT署名キー
- `NEXT_PUBLIC_SUPABASE_URL` — ローカルSupabase URL（`http://127.0.0.1:54331`）
- `SUPABASE_SERVICE_ROLE_KEY` — DB admin操作用サービスロールキー

**テスト環境フラグ**:
- `E2E_TEST=true` — テスト実行中フラグ。外部API呼び出し（Twilio SMS送信等）を条件付きスキップするために使用
- 外部APIモック方式: APIルート内で `process.env.E2E_TEST === 'true'` の場合、Twilio送信をスキップしDBにコードのみ挿入

**ロード順序**: `e2e/global-setup.ts` で `dotenv` を使い `.env.local` → `.env.test`（存在すれば上書き）の順でロード。

### 1. 認証ヘルパー（`e2e/helpers/auth.ts`）

`signJWT()` （`src/lib/auth/jwt.ts`）を直接インポートし、テスト用JWTを生成する。
ブラウザコンテキストにcookieをセットする関数を提供。

**JWT クレーム仕様**（`src/lib/auth/jwt.ts` の `JWTPayload` に準拠）:
```typescript
{
  user_id: string,       // prefix ID (usr_...)
  company_id: string | null,
  line_user_id: string,  // LINE ユーザーID
  role: 'admin' | 'member',
  phone_verified: boolean,
  phone_verified_at: number | null,
  // iat, exp は signJWT() が自動付与（HS256, 7日間）
}
```

**Cookie 属性**（`src/lib/auth/jwt.ts` の `cookieOptions` に準拠）:
```typescript
{
  name: 'enjine_session',
  httpOnly: true,
  secure: false,  // テスト環境は http://localhost
  sameSite: 'Lax',
  path: '/',
  domain: 'localhost',
}
```

**管理者JWT Cookie**:
```typescript
{
  name: 'admin_session_token',  // ADMIN_JWT_COOKIE_NAME
  // 同様の属性、ADMIN_JWT_SECRET で署名
}
```

```typescript
// 例: 認証済みユーザーとしてページを操作
await loginAsUser(page, {
  user_id: 'usr_SEED000000000000000001',
  company_id: 'cmp_SEED000000000000000001',
  line_user_id: 'U_yamada_taro',
  role: 'admin',
  phone_verified: true,
})
```

状態バリエーション:
- `loginAsUser()` — 完全登録済みユーザー
- `loginAsUnverifiedUser()` — SMS未検証ユーザー
- `loginAsNoCompanyUser()` — 企業未所属ユーザー
- `loginAsAdmin()` — 管理者（`admin_session_token` cookie 使用）

### 2. データベースヘルパー（`e2e/helpers/db.ts`）

Supabase admin client（`SUPABASE_SERVICE_ROLE_KEY` 使用、RLSバイパス）でテストデータの作成・クリーンアップを行う。

```typescript
// テスト用企業を作成
const company = await createTestCompany({ status: 'active' })
// テスト用ユーザーを作成
const user = await createTestUser({ company_id: company.id, role: 'admin' })
// テスト終了後にクリーンアップ
await cleanupTestData([company.id], [user.id])
```

- テストデータのIDは `generatePrefixedId()` で動的生成（シードデータと衝突しない）
- クリーンアップはテスト終了時に自動実行（`afterEach`）

**クリーンアップのカスケード削除順序**（FK依存の逆順）:
1. `messages` → 2. `chat_room_participants` → 3. `chat_rooms`
4. `reviews` → 5. `applications` → 6. `notifications`
7. `sms_verification_codes` → 8. `job_postings` → 9. `projects`
10. `construction_records` → 11. `user_availability`
12. `referrals` → 13. `anti_social_checks`
14. `users` → 15. `companies`

**並列テスト時のデータ衝突回避**:
- 各テストで生成するデータは `generatePrefixedId()` で一意（nanoid 22文字、衝突確率は実質ゼロ）
- 電話番号: テストごとに `090-9999-{4桁乱数}` 形式で一意生成
- LINE user ID: `U_test_{nanoid(8)}` 形式で一意生成
- シードデータは読み取り専用（変更・削除しない）

### 3. カスタムフィクスチャ（`e2e/fixtures/index.ts`）

Playwright の `test.extend()` で認証済みページを提供。

```typescript
export const test = base.extend<{
  authenticatedPage: Page      // 完全登録済みユーザー
  adminPage: Page              // 管理者
  secondCompanyPage: Page      // 2社目ユーザー（別BrowserContext）
  db: DatabaseHelper
}>({
  authenticatedPage: async ({ browser }, use) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    // signJWT() → addCookies() でセッション設定
    await use(page)
    await context.close()
  },
  adminPage: async ({ browser }, use) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    // signAdminJWT() → addCookies() で管理者セッション設定
    await use(page)
    await context.close()
  },
  secondCompanyPage: async ({ browser }, use) => {
    // 別のBrowserContextで2社目ユーザーを模擬
    const context = await browser.newContext()
    const page = await context.newPage()
    await use(page)
    await context.close()
  },
  db: async ({}, use) => { ... },
})
```

**複数ユーザーコンテキストの切り替え方式**:
- `browser.newContext()` で独立したBrowserContextを作成（cookie・storageが分離）
- 各コンテキストに別ユーザーのJWT cookieを設定
- 2社間テスト（41-4）では `authenticatedPage`（企業A）と `secondCompanyPage`（企業B）を同時使用

### 4. Playwright設定の拡張

```typescript
// playwright.config.ts への変更
- timeout: 30_000（デフォルト30秒）
- expect.timeout: 5_000
- globalSetup: './e2e/global-setup.ts'（環境変数ロード + DB接続確認）
- globalTeardown: './e2e/global-teardown.ts'（テストデータクリーンアップ）
```

**webServer 設定**:
- 現行の `command: 'npm run dev'` を維持（Supabase起動は手動前提）
- `reuseExistingServer: true`（ローカル開発時は既存サーバーを再利用）
- テスト実行前の前提条件: `npx supabase start` が完了済みであること
- `global-setup.ts` で Supabase ヘルスチェック（`http://127.0.0.1:54331/rest/v1/` へGET）を実行し、未起動ならエラーメッセージで案内

### 5. テストデータ分離戦略

- 各テストは自身のデータを作成し、終了時に削除する
- シードデータは読み取り専用として扱う（変更しない）
- 並列実行時の競合回避: テストごとにユニークなID・電話番号・LINE IDを生成（§2参照）
- DBリセット/シード投入タイミング: テストスイート全体の実行前に `supabase db reset` を1回実行（手動 or CI script）。個別テストではリセットしない

## 実装ステップ

0. **e2e/env.ts 作成** — テスト環境変数ロード・検証
   - `dotenv` で `.env.local` → `.env.test` の順にロード
   - 必須変数（`JWT_SECRET`, `ADMIN_JWT_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`）の存在チェック
   - `E2E_TEST=true` をセット
   - コミットポイント ✓

1. **e2e/helpers/auth.ts 作成** — JWT生成・cookie設定ヘルパー
   - `loginAsUser()`, `loginAsUnverifiedUser()`, `loginAsNoCompanyUser()`, `loginAsAdmin()`
   - JWT クレーム: `JWTPayload` 型に準拠（§1参照）
   - Cookie 属性: `cookieOptions` に準拠（§1参照）
   - コミットポイント ✓

2. **e2e/helpers/db.ts 作成** — DBヘルパー
   - `createTestCompany()`, `createTestUser()`, `createTestProject()`, `createTestApplication()`
   - `cleanupTestData()` — FK依存逆順のカスケード削除（§2の削除順序に従う）
   - 一意データ生成: 電話番号 `090-9999-{4桁乱数}`, LINE ID `U_test_{nanoid(8)}`
   - コミットポイント ✓

3. **e2e/fixtures/index.ts 作成** — カスタムフィクスチャ
   - `authenticatedPage`, `adminPage`, `secondCompanyPage`, `db` フィクスチャ
   - 各フィクスチャは独立した `browser.newContext()` を使用
   - コミットポイント ✓

4. **e2e/global-setup.ts, e2e/global-teardown.ts 作成** — グローバルセットアップ
   - `env.ts` をインポートして環境変数ロード
   - Supabaseヘルスチェック（`http://127.0.0.1:54331/rest/v1/` へGET）
   - 未起動時のエラーメッセージ: `"Supabase is not running. Run 'npx supabase start' first."`
   - teardown: テスト生成データのクリーンアップ（シードデータは保持）
   - コミットポイント ✓

5. **playwright.config.ts 更新** — 設定拡張
   - タイムアウト、globalSetup/Teardown、レポーター設定
   - `webServer`: 既存の `npm run dev` を維持、`reuseExistingServer: true`
   - 既存のsmoke.spec.tsが引き続き動作することを確認
   - コミットポイント ✓

6. **e2e/smoke.spec.ts 拡張** — 基盤動作確認
   - 新しいフィクスチャを使ったスモークテスト追加
   - 認証ヘルパーの動作確認テスト
   - コミットポイント ✓

## リスクとロールバック

| リスク | 対策 |
|--------|------|
| JWT_SECRET がテスト環境で未設定 | `.env.test` or globalSetupで設定 |
| Supabase未起動でテスト失敗 | globalSetupでヘルスチェック、エラーメッセージで案内 |
| prefix ID生成の衝突 | nanoid 22文字で衝突確率は実質ゼロ |

**ロールバック**: 新規ファイル追加のみ。削除で元に戻る。

## テスト計画

- 既存 `e2e/smoke.spec.ts` が引き続きパス
- 新しいフィクスチャを使ったスモークテストがパス
- 認証ヘルパーでJWT生成 → cookie設定 → 認証済みページアクセスが成功
- DBヘルパーでデータ作成 → クリーンアップが正常動作
