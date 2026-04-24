# Task 38: 案件紹介ページ自動生成

## 背景/目的

公開中の案件（プロジェクト）ごとに、SEO対応の公開ページを自動生成する。
検索エンジンからの流入を増やし、未登録ユーザーにも案件情報を閲覧可能にすることで、
プラットフォームへの新規登録・応募を促進する。

表示項目：案件名、作業内容、勤務地、期間、報酬、必要資格、投稿企業概要。
メタタグ・OGP自動設定、JSON-LD（JobPosting）埋め込み、CTAボタンを含む。

## 非ゴール

- 案件一覧ページ（フィルタ付き）の実装（別タスク）
- sitemap.xml への案件ページ追加（Task 36 SEO基盤の責務）
- 企業紹介ページの実装（Task 37）
- 公開サイト共通レイアウト・ヘッダー・フッターの実装（Task 36）
- ISR の基盤設定（Task 36）

## 関連する過去plan

- `docs/plans/2026-03-13_task15-project-crud-api.md` — 案件CRUD API（データソース）
- `docs/plans/2026-03-13_task17-project-search-browse.md` — 案件検索・閲覧
- `docs/plans/2026-03-14_task30-review-rating.md` — レビュー・評価（企業概要に表示）
- Task 36（SEO基盤）の plan は未作成。本タスクは Task 36 完了を前提とする

## 前提条件・制約

1. **Task 36（SEO基盤）完了が前提**: 公開ルートグループ `(public)`、共通レイアウト（ヘッダー・フッター）、CTAボタンコンポーネント、ISR設定は Task 36 で提供される
2. **prefix付きID**: 全テーブルで `prj_`, `cmp_` 等の prefix ID を使用（移行済み）
3. **公開対象**: `status = 'published'` の案件のみ表示
4. **認証不要**: 公開ページは未ログインユーザーでもアクセス可能
5. **既存コンポーネント活用**: `PublicProjectDetail`（`src/components/projects/PublicProjectDetail.tsx`）と `CompanyProfile`（`src/components/projects/CompanyProfile.tsx`）が存在するが、いずれも `'use client'` コンポーネント。公開ページは SSR/SSG が必要なため、Server Component 版を新規作成する
6. **データ取得**: `createAdminClient()` で Supabase にアクセスし、RLS をバイパスして公開データを取得。**取得カラムは公開項目のみにホワイトリスト化する**（rejection_reason 等の非公開フィールドは取得しない）
7. **Next.js 16 App Router**: `generateMetadata` で動的メタデータ生成
8. **middleware の認証制約**: 現在 `src/middleware.ts` の `PROTECTED_ROUTES` に `/projects` が含まれており、`/projects/*` へのアクセスは認証が必要。Task 36 で公開ルート用の例外設定が必要

## 設計方針

### 採用案: Server Component ベースの公開ページ

**ルーティング**: `src/app/(public)/projects/[id]/page.tsx`
- Task 36 が提供する `(public)` ルートグループ内に配置
- 既存の `src/app/projects/[id]/page.tsx`（認証必須）とは別ルート

**ルーティング競合の解消**（Task 36 の責務だが、本タスクで前提とする設計）:
- Next.js App Router では同一 URL パスを複数ルートグループで定義するとビルドエラーになる
- **想定される解決策**（Task 36 で確定）:
  - **案A**: 既存 `/projects/[id]` を `(protected)` ルートグループに移動し、`(public)` 側で公開ページを提供。認証状態に応じて middleware でルーティング
  - **案B**: 公開ページは別 URL パス（例: `/p/[id]`）で提供し、既存ルートは変更しない
  - **案C**: 既存ページを改修し、認証状態に応じて公開/認証済みビューを切り替え
- **本 Plan は案A/Bいずれでも対応可能なように、ページコンポーネント・データ取得・JSON-LD を独立モジュールとして設計する**。Task 36 実装後にルーティング部分のみ調整する

**middleware 対応**（Task 36 の責務）:
- `src/middleware.ts` の `isPublicRoute()` に公開案件ページのパスを追加する必要がある
- 例: `pathname.startsWith('/p/')` または `(public)` ルートグループ用の判定を追加

**メタデータ生成**: `generateMetadata` 関数をページファイルに実装
- title: `{案件名} | 建設円陣`
- description: 案件の作業内容から先頭120文字を抜粋（空の場合: `建設円陣の案件情報`）
- OGP: `og:title`, `og:description`, `og:type=article`, `og:url`（canonical URL）
- Twitter Card: `summary`（初期リリースでは OG 画像なしのため `summary_large_image` は見送り）
- `metadataBase`: 環境変数 `NEXT_PUBLIC_SITE_URL` から取得（Task 36 で設定想定）
- **無効ID・未公開案件の場合**: `generateMetadata` 内でも `notFound()` を返し、メタデータ生成をスキップ

**JSON-LD**: JobPosting スキーマ（schema.org）
- `@type: "JobPosting"`
- `title`: 案件名
- `description`: 作業内容
- `datePosted`: `created_at`（ISO 8601 形式）
- `validThrough`: `end_date`（ISO 8601 形式、未設定時は省略）
- `jobLocation`: `@type: "Place"` → `address: { @type: "PostalAddress", addressRegion: location }`
- `baseSalary`: compensation テキストからパース
  - パース仕様: 正規表現 `/[\d,]+/` で数値抽出（既存の `parseCompensationAmount()` を再利用）
  - パース成功時: `{ @type: "MonetaryAmount", currency: "JPY", value: { @type: "QuantitativeValue", value: <金額>, unitText: "DAY" } }`
  - パース不可時: `baseSalary` フィールドを省略（schema.org では optional）
- `hiringOrganization`: `@type: "Organization"` → `name`, `address`
- `employmentType`: `"CONTRACTOR"` 固定（建設業の案件は業務委託が基本。将来的に案件データに雇用形態フィールドを追加した場合に動的化を検討）
- 日付未設定時（`1970-01-01` or 空文字）: 該当フィールドを省略

**表示項目**:
| 項目 | データソース | 表示仕様 | 空/null時 |
|------|-------------|---------|-----------|
| 案件名 | `projects.title` | h1、ページタイトル | （必須フィールド） |
| 作業内容 | `projects.description` | 本文テキスト（whitespace-pre-wrap） | 「未設定」 |
| 勤務地 | `projects.location` | テキスト | 「未設定」 |
| 期間 | `projects.start_date` ~ `projects.end_date` | YYYY/MM/DD 形式 | 「未設定」 |
| 報酬 | `projects.compensation` | テキスト（例：「日当 25,000円」） | 「未設定」 |
| 必要資格 | `projects.required_qualifications[]` | Badge リスト | null/空配列時は非表示 |
| 必要な職種 | `projects.required_job_categories[]` | Badge リスト | null/空配列時は非表示 |
| 必要人数 | `projects.required_headcount` | テキスト（「N名」） | 表示 |
| 経験年数 | `projects.required_experience_years` | テキスト（「N年以上」） | null時は非表示 |
| 投稿企業概要 | companies INNER JOIN | 企業名、住所、強み、得意分野、ロゴ、評価、バッジ | 企業 inactive/不存在時は案件自体を404 |

**CTAボタン**: 公開ページでは常時表示（セッション判定不要）
- 公開ページは ISR でキャッシュされるため、ユーザーごとの表示分岐はキャッシュと相性が悪い
- **方針**: CTAボタンは常時表示。ログイン済みユーザーがアクセスした場合は認証済みページ（`/projects/[id]`）へのリンクで対応
- 「この案件に応募する」→ `/auth/register?redirect=/projects/[id]` へ遷移（未登録者は登録後にリダイレクト）
- 「無料で会員登録」→ `/auth/register` へ遷移
- Task 36 が提供する共通CTAコンポーネントを使用（未実装の場合はインライン実装）

**ISR**: Task 36 が提供する `revalidate` 設定を利用（想定: 3600秒 = 1時間）

### 見送った案

1. **既存 `PublicProjectDetail` コンポーネントの直接再利用**
   - 理由: `'use client'` コンポーネントであり、SSR/SSG でのメタデータ生成・JSON-LD 埋め込みに適さない。`useRouter` 等のクライアント依存もある
   - 代替: Server Component として新規作成し、表示ロジック（InfoItem等）は共通化を検討

2. **API Route 経由でデータ取得**
   - 理由: Server Component から直接 Supabase にアクセスする方が効率的。API Route を経由する必要なし
   - SSR 時のデータ取得は `createAdminClient()` で直接行う

3. **`og:image` の動的生成（OG Image API）**
   - 理由: 初期リリースでは不要。案件に画像がない場合が多い
   - 将来検討: Next.js の `ImageResponse` で動的OG画像を生成

4. **CTA のセッション判定による出し分け**
   - 理由: ISR キャッシュとの相性が悪い。全ユーザーに同一HTMLを返すべき
   - 代替: 常時CTA表示。認証済みユーザーはアプリ内ページへ誘導

## 影響範囲

### 新規作成ファイル（5ファイル）
| ファイル | 目的 |
|---------|------|
| `src/app/(public)/projects/[id]/page.tsx` | 公開案件詳細ページ（generateMetadata + Server Component）※パスは Task 36 設計に依存 |
| `src/lib/projects/public.ts` | 公開案件データ取得関数（認証不要、カラムホワイトリスト） |
| `src/lib/seo/jsonld.ts` | JSON-LD 生成ヘルパー（JobPosting スキーマ） |
| `src/components/public/ProjectPageContent.tsx` | 公開案件表示 Server Component |
| `__tests__/lib/seo/jsonld.test.ts` | JSON-LD 生成のユニットテスト |

### 既存ファイルへの影響
- Task 36 が提供する `(public)` レイアウト・CTAコンポーネントを使用するため、それらへの依存が発生
- 既存の `src/app/projects/[id]/page.tsx` は変更しない（認証済みユーザー用として維持）
- 既存の `PublicProjectDetail.tsx`, `CompanyProfile.tsx` は変更しない（アプリ内用として維持）
- `src/middleware.ts` は Task 36 で対応（公開ルート例外追加）

## 実装ステップ

### Step 0: Task 36 依存の確認 [ゲート]
- Task 36 の実装状態を確認し、以下が利用可能であることを検証する:
  - `(public)` ルートグループまたは公開ページ用の URL パス設計
  - `src/middleware.ts` の公開ルート例外設定
  - 環境変数 `NEXT_PUBLIC_SITE_URL`（metadataBase 用）
  - 共通レイアウト・CTA コンポーネント（なければインライン実装でフォールバック）
- Task 36 未完了の場合でも Step 1〜3（データ取得・JSON-LD・コンポーネント）は先行実装可能。Step 4（ルート配置）は Task 36 完了後に調整

### Step 1: 公開案件データ取得関数 [コミットポイント]
- `src/lib/projects/public.ts` を作成
- `getPublicProject(id: string)` 関数:
  - **ID バリデーション（最優先）**: `isValidPrefixedId(id, 'prj')` で不正IDを早期に弾く。不正時は `null` 返却（Supabase クエリを実行しない）
  - `createAdminClient()` で Supabase アクセス
  - **カラムホワイトリスト**（公開項目のみ select）:
    ```
    projects: id, title, description, location, start_date, end_date,
              compensation, required_job_categories, required_headcount,
              required_qualifications, required_experience_years,
              status, created_at
    companies (INNER JOIN): id, name, address, strengths, specialties,
              logo_url, average_rating, identity_verification_status,
              anti_social_check_status, anti_social_check_expires_at, referral_badge
    ```
  - **rejection_reason, created_by_user_id, photo_urls 等の非公開フィールドは取得しない**
  - `status = 'published'` フィルタ
  - companies は `!inner` JOIN（企業が存在しない or inactive の案件は取得しない）
  - 企業の `status = 'active'` もフィルタ条件に含める
- 返却型: 専用の `PublicProjectResponse` 型を定義（既存の `ProjectDetailWithCompanyResponse` から不要フィールドを除外）

### Step 2: JSON-LD ヘルパー + テスト [コミットポイント]
- `src/lib/seo/jsonld.ts` を作成
- `generateJobPostingJsonLd(project, company)` 関数:
  - schema.org の JobPosting スキーマに準拠
  - `@context: "https://schema.org"`, `@type: "JobPosting"`
  - `title`: 案件名
  - `description`: 作業内容
  - `datePosted`: `created_at` を ISO 8601 に変換
  - `validThrough`: `end_date` を ISO 8601 に変換（`1970-01-01` or 空文字の場合は省略）
  - `jobLocation`: `{ @type: "Place", address: { @type: "PostalAddress", addressRegion: location } }`（location 空の場合は省略）
  - `baseSalary`:
    - `parseCompensationAmount()` で数値抽出（`src/lib/projects/search.ts` から import）
    - 成功時: `{ @type: "MonetaryAmount", currency: "JPY", value: { @type: "QuantitativeValue", value: <金額>, unitText: "DAY" } }`
    - 失敗時: フィールド自体を省略
  - `hiringOrganization`: `{ @type: "Organization", name: <企業名>, address: <住所> }`
  - `employmentType`: `"CONTRACTOR"` 固定
- `__tests__/lib/seo/jsonld.test.ts` でユニットテスト:
  - 正常系: 全フィールド揃っている場合 → 完全な JSON-LD 出力
  - compensation パース不可（「応相談」等）→ baseSalary 省略
  - 日付未設定（`1970-01-01` / 空文字）→ validThrough 省略
  - location 空 → jobLocation 省略
  - null/空配列フィールド → 該当プロパティ省略

### Step 3: 公開案件表示コンポーネント [コミットポイント]
- `src/components/public/ProjectPageContent.tsx` を作成（Server Component、`'use client'` なし）
- 表示項目: 案件名(h1)、作業内容、勤務地、期間、報酬、必要資格、必要職種、必要人数、経験年数
  - `required_qualifications` / `required_job_categories` が null/空配列の場合はセクション非表示
  - テキストフィールドが空/null の場合は「未設定」を表示
- 投稿企業概要セクション: 企業名、住所、強み、得意分野、ロゴ、平均評価、バッジ
- CTA ボタン: **常時表示**（セッション判定なし、ISRキャッシュ互換）
  - Task 36 の共通コンポーネントがあればそれを使用
  - なければインラインで実装: 「この案件に応募する」「無料で会員登録」
- レスポンシブデザイン（モバイルファースト）
- 既存の `PublicProjectDetail` のデザインパターンを踏襲

### Step 4: 公開ページルート + メタデータ [コミットポイント]
- `src/app/(public)/projects/[id]/page.tsx` を作成（パスは Task 36 設計に依存）
- `generateMetadata`:
  - `getPublicProject(id)` でデータ取得
  - 取得失敗時（null）: `notFound()` を返す（メタデータ生成もスキップ）
  - `metadataBase`: `new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://enjine.app')`
  - title / description / OGP / canonical URL を設定
  - description が空の場合: `建設円陣の案件情報` をフォールバック
- ページ本体: `getPublicProject` でデータ取得 → `ProjectPageContent` で表示
  - `generateMetadata` と本体で同じ `getPublicProject` を呼ぶが、Next.js の Request Deduplication により1回のみ実行される
- JSON-LD を `<script type="application/ld+json">` として埋め込み
- ISR: `export const revalidate = 3600`（Task 36 の設定に合わせて調整）
- 404: 案件が見つからない or published でない or 企業が inactive の場合は `notFound()`

### Step 5: テスト・検証 [コミットポイント]
- JSON-LD ユニットテスト実行・通過確認
- lint / type-check 通過確認
- ビルド確認（`npm run build`）
- 手動検証: 公開ページにアクセスし、表示項目・メタタグ・JSON-LD を確認
- セルフレビューループ実施

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|--------|------|
| Task 36 未完了で実装不可 | 高 | Step 1〜3 は先行実装可能。Step 4 のルート配置のみ Task 36 依存 |
| `/projects/[id]` のルーティング競合（middleware + 同一パス二重定義） | 高 | Task 36 がルーティング設計・middleware 修正を担当。本タスクはコンポーネント・ロジックを独立モジュールとして設計し、どの URL パスでも配置可能にする |
| admin client による非公開データ漏洩 | 中 | select カラムをホワイトリスト化。rejection_reason, created_by_user_id 等を取得しない |
| JSON-LD の JobPosting スキーマ不備 | 低 | Google Rich Results Test で検証。不備があれば修正 |
| compensation パース精度の限界 | 低 | パース不可時は baseSalary を省略。将来的に構造化フィールド追加を検討 |

**ロールバック**: 新規ファイルの追加のみで既存コードを変更しないため、ファイル削除でロールバック可能。

## テスト計画

1. **ユニットテスト**
   - `generateJobPostingJsonLd`: 全フィールド正常系、部分欠損（compensation/location/dates）、エッジケース
   - `getPublicProject`: 不正ID → null 返却、published のみ取得、企業 inactive → null

2. **統合テスト（手動）**
   - 公開ページアクセス → 全表示項目の確認
   - 未公開案件へのアクセス → 404
   - 無効 ID（不正フォーマット）→ 404
   - 企業が inactive の案件 → 404
   - メタタグ確認（ページソース表示）
   - JSON-LD 確認（Google Rich Results Test）
   - CTA ボタン動作確認（遷移先）
   - null/空配列フィールドの表示確認（非表示 or 「未設定」）

3. **SEO 検証**
   - `curl -s <URL> | grep '<title>'` でタイトル確認
   - `curl -s <URL> | grep 'application/ld+json'` で JSON-LD 確認
   - OGP デバッガー（各 SNS の確認ツール）で共有プレビュー確認

## 未決事項

1. **Task 36 のルーティング設計**: 案A（ルートグループ移動）/ 案B（別URL）/ 案C（既存改修）のどれか。本 Plan はいずれでも対応可能な設計だが、Step 4 のファイル配置先が変わる
2. **OG画像**: 初期リリースでは動的生成しない。将来的に `next/og` (ImageResponse) での生成を検討
3. **企業ページへのリンク**: 投稿企業概要から企業詳細ページへのリンクは Task 37 完了後に追加
4. **compensation の構造化データ化**: 現在テキスト形式（「日当 25,000円」）。パース精度に限界があるため、将来的に構造化フィールドの追加を検討
5. **`NEXT_PUBLIC_SITE_URL` 環境変数**: Task 36 で設定される想定。未設定時は `https://enjine.app` をフォールバック
