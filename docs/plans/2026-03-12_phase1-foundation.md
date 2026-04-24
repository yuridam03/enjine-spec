# Phase 1 基盤セットアップ Plan

**日付:** 2026-03-12
**タグ:** foundation, setup, database, storage
**ステータス:** Approved (codex再レビュー指摘反映済み)

---

## 背景 / 目的

建設業界向け企業間マッチングプラットフォーム「建設円陣」の新規開発基盤を構築する。
既存の `engine/` サブモジュール（Firebase/NestJS）とは独立した、Next.js App Router + Supabase の新規プロジェクトとして構築する。

本 Plan は task.md のタスク 1〜3（プロジェクト初期セットアップ、データベースセットアップ、ファイルストレージセットアップ）をカバーする。

## 非ゴール（今回やらないこと）

- 認証実装（LINE Login, SMS — タスク 4〜7）
- ビジネスロジック・UI画面の実装
- デプロイ設定（Vercel, 本番 Supabase）
- 外部API連携（Stripe, Twilio, LINE）

## 関連する過去 plan

該当なし（本プロジェクト初の plan）。

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- Node.js 25.x, npm 11.x 環境
- Docker が必要（Supabase ローカル開発用）。未導入の場合は `brew install --cask docker` で事前インストール
- TDD（テストファースト）方針
- 仮登録企業・SMS未認証ユーザーの機能制限はアプリケーション層（ミドルウェア）で実装（タスク 4〜7 のスコープ）。Phase 1 の RLS はデータアクセス制御のみ担当

---

## タスク 1: プロジェクト初期セットアップ

### 1.1 Next.js プロジェクト作成

**非空ディレクトリ対処手順:**
1. 一時ディレクトリで `create-next-app` を実行:
   ```bash
   npx create-next-app@latest /tmp/enjine-init --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
   ```
2. 生成されたファイルをプロジェクトルートにコピー（既存ファイルは上書きしない）:
   ```bash
   rsync -av --ignore-existing /tmp/enjine-init/ /Users/uenoyama/claude_projects/enjine_app/
   ```
3. 競合確認: `docs/`, `engine/`, `.gitignore`, `pre_infomation/` が上書きされていないことを確認
4. 一時ディレクトリを削除: `rm -rf /tmp/enjine-init`

- `--src-dir`: ソースコードを `src/` 配下に分離
- `--app`: App Router（Pages Router ではない）

### 1.1.1 追加パッケージインストール順序

`create-next-app` 完了後、以下の順序でインストール:

```bash
# 1. Supabase
npm install @supabase/supabase-js @supabase/ssr

# 2. Dev: テストツール
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom

# 3. Dev: Playwright
npm install -D @playwright/test
npx playwright install chromium

# 4. Dev: Prettier + ESLint
npm install -D prettier eslint-config-prettier prettier-plugin-tailwindcss

# 5. Dev: Supabase CLI
npm install -D supabase
```

### 1.1.2 手動作成が必要なファイル

`create-next-app` が生成**しない**ファイルで、手動作成が必要なもの:
- `.prettierrc` — Prettier 設定
- `vitest.config.ts` — Vitest 設定
- `playwright.config.ts` — Playwright 設定
- `.env.example` — 環境変数テンプレート
- `src/__tests__/setup.ts` — Vitest セットアップ
- `src/__tests__/unit/smoke.test.ts` — スモークテスト
- `e2e/smoke.spec.ts` — E2E スモークテスト
- `docs/plans/README.md` — Plan 索引
- `docs/plans/lessons.md` — 学び記録

### 1.2 ディレクトリ構成

```
enjine_app/
├── .env.local                  # ローカル環境変数（git-ignored）
├── .env.example                # 環境変数テンプレート（committed）
├── .eslintrc.json
├── .prettierrc
├── .gitignore                  # Next.js + Supabase 用に拡張
├── next.config.ts
├── tailwind.config.ts
├── tsconfig.json
├── vitest.config.ts
├── playwright.config.ts
├── package.json
├── docs/
│   └── plans/
│       ├── README.md           # Plan 索引
│       └── lessons.md          # 学び記録
├── supabase/
│   ├── config.toml
│   ├── migrations/             # タイムスタンプ順マイグレーション
│   └── seed.sql                # ローカル開発用シードデータ
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── globals.css
│   │   ├── (auth)/             # 認証ルートグループ
│   │   ├── (app)/              # 認証済みアプリルートグループ
│   │   │   ├── layout.tsx
│   │   │   ├── dashboard/
│   │   │   ├── company/
│   │   │   ├── projects/
│   │   │   ├── messages/
│   │   │   ├── notifications/
│   │   │   └── profile/
│   │   ├── (public)/           # 公開 SEO ページ
│   │   ├── admin/              # 運営管理画面
│   │   └── api/                # API Routes
│   │       ├── auth/
│   │       ├── companies/
│   │       ├── users/
│   │       ├── projects/
│   │       ├── applications/
│   │       ├── messages/
│   │       ├── notifications/
│   │       ├── reviews/
│   │       ├── job-postings/
│   │       ├── referrals/
│   │       └── feed/
│   ├── components/
│   │   ├── ui/                 # 基本UIプリミティブ
│   │   ├── forms/
│   │   ├── layout/             # Header, Footer, Nav
│   │   └── features/           # 機能別コンポーネント
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts       # ブラウザ用クライアント
│   │   │   ├── server.ts       # サーバー用クライアント
│   │   │   ├── admin.ts        # Service role クライアント
│   │   │   └── storage.ts      # ストレージヘルパー
│   │   ├── utils/
│   │   └── constants/
│   ├── types/
│   │   ├── database.ts         # Supabase 自動生成型
│   │   └── *.ts                # ドメイン型定義
│   ├── hooks/
│   └── __tests__/
│       ├── unit/
│       └── integration/
└── e2e/                        # Playwright E2E テスト
```

### 1.3 TypeScript 設定

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "forceConsistentCasingInFileNames": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

### 1.4 ESLint + Prettier

**.eslintrc.json:**
```json
{
  "extends": ["next/core-web-vitals", "next/typescript", "prettier"],
  "rules": {
    "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_" }],
    "@typescript-eslint/no-explicit-any": "warn"
  }
}
```

**.prettierrc:**
```json
{
  "printWidth": 100,
  "semi": false,
  "singleQuote": true,
  "trailingComma": "none",
  "plugins": ["prettier-plugin-tailwindcss"]
}
```

### 1.5 Vitest 設定

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/__tests__/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/__tests__/**']
    }
  },
  resolve: {
    alias: { '@': resolve(__dirname, './src') }
  }
})
```

### 1.6 Playwright 設定

```typescript
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'Mobile Chrome', use: { ...devices['Pixel 5'] } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
})
```

### 1.7 NPM Scripts

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint . --max-warnings 0",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "type-check": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "test:e2e": "playwright test",
    "test:e2e:ui": "playwright test --ui",
    "db:start": "npx supabase start",
    "db:stop": "npx supabase stop",
    "db:reset": "npx supabase db reset",
    "db:migration:new": "npx supabase migration new",
    "db:generate-types": "npx supabase gen types typescript --local > src/types/database.ts",
    "verify": "npm run lint && npm run type-check && npm run test"
  }
}
```

---

## タスク 2: データベースセットアップ

### 2.1 Supabase ローカル開発初期化

```bash
npx supabase init
npx supabase start
```

`supabase start` の出力から `API URL`, `anon key`, `service_role key` を `.env.local` に設定。

### 2.2 マイグレーション戦略

テーブルごとに個別マイグレーションファイルを作成（ロールバック粒度確保）。

### 2.3 マイグレーションファイル一覧

| # | ファイル名 | 内容 |
|---|-----------|------|
| 0 | `20260312000000_create_updated_at_function.sql` | `update_updated_at_column()` トリガー関数 |
| 1 | `20260312000001_create_companies.sql` | companies テーブル + updated_at トリガー |
| 2 | `20260312000002_create_users.sql` | users テーブル + updated_at トリガー |
| 3 | `20260312000003_create_construction_records.sql` | construction_records テーブル + updated_at トリガー |
| 4 | `20260312000004_create_user_availability.sql` | user_availability テーブル |
| 5 | `20260312000005_create_projects.sql` | projects テーブル + updated_at トリガー |
| 6 | `20260312000006_create_applications.sql` | applications テーブル + updated_at トリガー |
| 7 | `20260312000007_create_chat_rooms.sql` | chat_rooms テーブル |
| 8 | `20260312000008_create_messages.sql` | messages テーブル |
| 9 | `20260312000009_create_notifications.sql` | notifications テーブル |
| 10 | `20260312000010_create_reviews.sql` | reviews テーブル |
| 11 | `20260312000011_create_job_postings.sql` | job_postings テーブル + updated_at トリガー |
| 12 | `20260312000012_create_referrals.sql` | referrals テーブル |
| 13 | `20260312000013_create_sms_verification_codes.sql` | sms_verification_codes テーブル |
| 14 | `20260312000014_create_indexes.sql` | 全11インデックス |
| 15 | `20260312000015_create_rls_policies.sql` | RLS有効化 + 全ポリシー |
| 16 | `20260312000016_create_storage_buckets.sql` | ストレージバケット作成 + ポリシー |

### 2.4 DB スキーマ（design.md 準拠）

design.md の SQL を**そのまま**使用する。追加するのは `updated_at` トリガーのみ。

#### updated_at トリガー関数
```sql
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

#### updated_at トリガーを追加するテーブル
- companies, users, construction_records, projects, applications, job_postings

#### updated_at がないテーブル（トリガー不要）
- user_availability, chat_rooms, messages, notifications, reviews, referrals, sms_verification_codes

### 2.5 インデックス（design.md 準拠）

```sql
CREATE INDEX idx_users_company_id ON users(company_id);
CREATE INDEX idx_users_line_user_id ON users(line_user_id);
CREATE INDEX idx_construction_records_user_id ON construction_records(user_id);
CREATE INDEX idx_projects_company_id ON projects(company_id);
CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_applications_project_id ON applications(project_id);
CREATE INDEX idx_messages_chat_room_id ON messages(chat_room_id);
CREATE INDEX idx_notifications_user_id_is_read ON notifications(user_id, is_read);
CREATE INDEX idx_job_postings_status ON job_postings(status);
CREATE INDEX idx_companies_receiving_interest ON companies(receiving_interest, receiving_interest_set_at);
CREATE INDEX idx_companies_status ON companies(status);
```

### 2.6 RLS ポリシー方針

#### 認証モデル
本アプリはカスタム認証（LINE Login + JWT）を使用し、Supabase Auth は使わない。
`auth.uid()` は直接利用できないため、カスタム JWT クレームからユーザー ID を抽出する。

#### アクセスパターン

| パターン | 使用キー | RLS |
|---------|---------|-----|
| サーバーサイド API Routes（書き込み系） | service_role | バイパス |
| クライアント直接アクセス（Realtime等） | anon | RLS 適用 |
| 管理ダッシュボード | service_role | バイパス |

#### ヘルパー関数
```sql
-- JWT からユーザー ID を抽出
CREATE OR REPLACE FUNCTION auth.requesting_user_id()
RETURNS UUID AS $$
  SELECT COALESCE(
    current_setting('request.jwt.claims', true)::json->>'user_id',
    current_setting('request.jwt.claim.user_id', true)
  )::UUID;
$$ LANGUAGE sql STABLE;

-- ユーザーの所属企業 ID を取得
CREATE OR REPLACE FUNCTION auth.requesting_user_company_id()
RETURNS UUID AS $$
  SELECT company_id FROM users WHERE id = auth.requesting_user_id();
$$ LANGUAGE sql STABLE;
```

#### 主要 RLS ポリシー

**companies:**
- SELECT: active な企業は全ユーザーが閲覧可能 / 自社は任意ステータスで閲覧可能
- UPDATE: 自社の admin のみ

**users:**
- SELECT: 自分自身 / 同一企業メンバー
- UPDATE: 自分自身のみ

**construction_records:**
- CRUD: 自分のレコードのみ
- SELECT: 同一企業メンバーの閲覧可

**projects:**
- SELECT: published は全ユーザー / 自社案件は任意ステータス
- INSERT/UPDATE: 自社メンバーのみ

**applications:**
- SELECT: 応募元企業 / 案件投稿企業
- INSERT: 自社としてのみ応募可
- UPDATE: 案件投稿企業のみ（承認/見送り）

**chat_rooms / messages:**
- SELECT: participant_user_ids に含まれるユーザーのみ
- INSERT (messages): 参加者かつ sender_user_id = 自分

**notifications:**
- SELECT/UPDATE: 自分の通知のみ

**reviews:**
- SELECT: 全ユーザー閲覧可
- INSERT: 自社として投稿

**job_postings:**
- SELECT: published は全ユーザー / 自社は任意ステータス
- INSERT/UPDATE: 自社のみ

**referrals:**
- クライアント直接アクセスなし（service_role 経由のみ）

**user_availability:**
- SELECT: 全ユーザー閲覧可（検索用）
- INSERT/UPDATE/DELETE: 自分のレコードのみ

**sms_verification_codes:**
- クライアント直接アクセスなし（service_role 経由のみ）

### 2.7 Supabase クライアント設定

3つのクライアント構成:

| クライアント | ファイル | 用途 |
|------------|--------|------|
| Browser | `src/lib/supabase/client.ts` | ブラウザからの anon アクセス |
| Server | `src/lib/supabase/server.ts` | Server Component / Route Handler |
| Admin | `src/lib/supabase/admin.ts` | service_role（RLS バイパス） |

### 2.8 型生成

```bash
npx supabase gen types typescript --local > src/types/database.ts
```

design.md の TypeScript インターフェース（Company, User 等）をドメイン型として `src/types/` に定義。

### 2.9 シードデータ

`supabase/seed.sql` に最小限の開発用データ:
- サンプル企業 2〜3社（provisional, active 混在）
- サンプルユーザー 3〜5名
- サンプル案件 1〜2件
- サンプル施工実績

---

## タスク 3: ファイルストレージセットアップ

### 3.1 ストレージバケット設計

| バケット名 | 公開/非公開 | サイズ制限 | 許可MIME | 用途 |
|-----------|----------|----------|---------|------|
| `companies` | public | 8MB | image/jpeg, image/png | ロゴ・写真 |
| `job-postings` | public | 8MB | image/jpeg, image/png | 求人画像 |
| `messages` | private | 8MB | image/jpeg, image/png, application/pdf | チャット添付 |

### 3.2 バケット作成 SQL

```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('companies', 'companies', true, 8388608, ARRAY['image/jpeg', 'image/png']),
  ('job-postings', 'job-postings', true, 8388608, ARRAY['image/jpeg', 'image/png']),
  ('messages', 'messages', false, 8388608, ARRAY['image/jpeg', 'image/png', 'application/pdf']);
```

### 3.3 ストレージパス構造（design.md 準拠）

```
/companies/{companyId}/logo.{ext}
/companies/{companyId}/photos/{photoId}.{ext}
/job-postings/{jobPostingId}/images/{imageId}.{ext}
/messages/{chatRoomId}/{messageId}/{filename}.{ext}
```

### 3.4 ストレージ RLS ポリシー

- **companies バケット**: 全ユーザー閲覧可 / 自社フォルダのみ書き込み可
- **job-postings バケット**: 全ユーザー閲覧可 / 自社求人フォルダのみ書き込み可
- **messages バケット**: チャット参加者のみ閲覧・書き込み可

### 3.5 ストレージヘルパー

`src/lib/supabase/storage.ts`:
- バケット名定数
- アップロード制限定数（8MB, JPG/PNG）
- パスビルダー関数（design.md 構造に準拠）
- バリデーション関数

---

## 環境変数一覧

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<supabase start で取得>
SUPABASE_SERVICE_ROLE_KEY=<supabase start で取得>

# LINE Login
LINE_CHANNEL_ID=
LINE_CHANNEL_SECRET=
LINE_CALLBACK_URL=http://localhost:3000/api/auth/line/callback

# LINE Messaging API
LINE_MESSAGING_CHANNEL_ACCESS_TOKEN=

# Twilio
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=

# Stripe
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
JWT_SECRET=<ランダム生成>
```

## 依存パッケージ一覧

### Production
| パッケージ | バージョン | 用途 |
|-----------|----------|------|
| next | ^15.2 | フレームワーク |
| react | ^19.0 | UI |
| react-dom | ^19.0 | UI |
| @supabase/supabase-js | ^2.49 | Supabase クライアント |
| @supabase/ssr | ^0.5 | SSR 対応 |

### Development
| パッケージ | バージョン | 用途 |
|-----------|----------|------|
| typescript | ^5.7 | 型チェック |
| @types/react | ^19.0 | React 型定義 |
| @types/react-dom | ^19.0 | ReactDOM 型定義 |
| @types/node | ^22 | Node.js 型定義 |
| tailwindcss | ^4.0 | CSS |
| @tailwindcss/postcss | ^4.0 | PostCSS |
| postcss | ^8 | PostCSS |
| eslint | ^9 | Linter |
| eslint-config-next | ^15.2 | Next.js ESLint |
| eslint-config-prettier | ^10 | Prettier 互換 |
| prettier | ^3.5 | フォーマッター |
| prettier-plugin-tailwindcss | ^0.6 | Tailwind クラスソート |
| vitest | ^3.0 | ユニットテスト |
| @vitejs/plugin-react | ^4 | Vitest React |
| jsdom | ^26 | テスト環境 |
| @testing-library/react | ^16 | React テスト |
| @testing-library/jest-dom | ^6 | DOM マッチャー |
| @playwright/test | ^1.50 | E2E テスト |
| supabase | ^2.15 | Supabase CLI |

---

## TDD 方針

各タスクで以下の順序を遵守:

1. **テストを先に書く**: 期待する動作をテストで定義
2. **最小実装**: テストを通す最小限のコードを書く
3. **リファクタリング**: テストが通る状態を維持しつつ改善

### テスト種別

| テスト | 対象 | ツール |
|--------|------|--------|
| ユニットスモーク | プロジェクトセットアップ確認 | Vitest |
| DB 統合テスト | 13テーブル・制約・トリガー・RLS | Vitest + ローカル Supabase |
| ストレージ統合テスト | バケット・制限・MIME | Vitest + ローカル Supabase |
| E2E スモーク | ホームページ表示 | Playwright |
| 型生成検証 | supabase gen types 成功 | CLI |
| Lint + 型チェック | エラーゼロ | npm run verify |

---

## 実装順序

1. `docs/plans/` ディレクトリ作成・Plan 保存
2. Task 1: 一時ディレクトリで `create-next-app` → ファイルコピー → .gitignore 拡張 → 追加パッケージインストール（1.1.1 の順序） → TypeScript 確認 → ESLint/Prettier 設定 → Tailwind カスタマイズ → Vitest 設定 + セットアップファイル → Playwright 設定 → 環境変数テンプレート → 手動作成ファイル（1.1.2）
3. **Task 1 検証**: `npm run verify` 通過 + `npm run build` 成功 + スモークテスト通過
4. **コミット**: `feat: initialize Next.js project with dev tooling`
5. Task 2: Docker 起動確認 → `npx supabase init` → `npx supabase start` → .env.local にキー設定 → マイグレーション作成（0〜15） → `npx supabase db reset` でマイグレーション適用 → 型生成 → ドメイン型定義 → Supabase クライアント設定 → DB 統合テスト → シードデータ
6. **Task 2 検証**: `npx supabase db reset` 成功 + 全テーブル存在確認 + RLS 有効確認 + 統合テスト通過 + `npx supabase gen types` 成功
7. **コミット**: `feat: add Supabase database schema with RLS policies`
8. Task 3: ストレージバケットマイグレーション（16） → `npx supabase db reset` で適用 → ストレージヘルパーユーティリティ → ストレージ統合テスト
9. **Task 3 検証**: バケット存在確認 + 8MB 制限確認 + MIME 制限確認 + ストレージテスト通過
10. **コミット**: `feat: configure Supabase storage buckets`
11. **最終検証**: `npm run verify` + `npm run build` + 全テスト通過
12. **design.md 準拠チェック**: diff でスキーマが design.md と一致することを確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| `create-next-app` が非空ディレクトリで失敗 | 一時ディレクトリ方式（1.1 参照） |
| Supabase CLI 未インストール | dev dependency としてインストール |
| Docker 未導入 | 事前チェック `docker --version`。未導入なら `brew install --cask docker` |
| カスタム認証と RLS の整合性 | Phase 1 では service_role 中心、認証実装時に RLS 調整 |
| Next.js 15.2 + React 19 の互換性 | バージョン固定、テスト徹底 |
| 仮登録/SMS未認証の機能制限 | アプリケーション層ミドルウェアで実装（タスク 4〜7）。RLS は関与しない |

**ロールバック**: 各タスクが個別コミットのため、`git revert` で個別に戻せる。

---

## 決定事項（2026-03-12 ヒクグモ確認済み）

- Supabase クラウドプロジェクト作成は **CLI** で行う
- Tailwind カスタムカラーパレットはジン裁量で決定
- messages バケットは **PDF も許可**（image/jpeg, image/png, application/pdf）

---

## 実装 PR

_（実装後に記載）_

---

## Codex レビュー結果（2026-03-12 再レビュー）

### 総合評価
OK（軽微な指摘あり — ブロッカーなし）

### 指摘事項

1. **referrals テーブルの RLS ポリシーが未定義**: セクション 2.6 の RLS ポリシーに referrals テーブルが含まれていない。migration 15 で全テーブルに RLS を有効化する場合、ポリシーなしだと anon key でのアクセスが完全にブロックされる。service_role 経由のみのアクセスであれば問題ないが、`sms_verification_codes` と同様に「クライアント直接アクセスなし（service_role 経由のみ）」と明示すべき。

2. **user_availability テーブルの RLS ポリシーが未定義**: 同様に user_availability のポリシーが言及されていない。対応可能日程は検索機能（Requirement 6: 対応可能日程での絞り込み）でも使用されるため、SELECT ポリシーの設計が必要。最低限「自分のレコードの CRUD」と「他ユーザーの日程の SELECT（検索用）」を定義すべき。ただし検索が service_role 経由なら、自分のレコードの CRUD のみで可。

### 推奨事項

1. **design.md の reviews.comment 型不一致への対応**: design.md の SQL では `comment TEXT`（NULL 許可）だが、TypeScript インターフェースでは `comment: string`（非 NULL）。plan は「design.md の SQL をそのまま使用」と明記しているため SQL 側（NULL 許可）が正。実装時にドメイン型を `comment: string | null` とすることを推奨。

2. **messages バケットのストレージ RLS 実装複雑性**: messages バケットの「チャット参加者のみ閲覧・書き込み可」ポリシーは、`chat_rooms.participant_user_ids` との結合クエリが必要。ストレージポリシー内でのサブクエリ実行となるため、実装時にパフォーマンスを検証すること。

3. **auth.requesting_user_company_id() のサブクエリ性能**: この関数は RLS 評価のたびに users テーブルへサブクエリを実行する。`idx_users_company_id` インデックスは定義済みだが、id による検索（PRIMARY KEY）であるため実質問題なし。ただし高頻度アクセス時は JWT クレームに `company_id` を含める最適化を将来検討してもよい。

4. **マイグレーション 0 番の依存関係明示**: `update_updated_at_column()` 関数（migration 0）は後続 6 つのマイグレーションの暗黙の前提条件。ファイル名のタイムスタンプ順で解決されているが、migration 1〜6 のファイル冒頭にコメントで依存を明示すると保守性が向上する。
