# Task 39: 公開サイト一覧ページ・サイトマップ

## 背景/目的

Requirement 17 に基づき、公開Webサイトに企業一覧ページ・案件一覧ページ（エリア・職種フィルタ付き）を提供し、sitemap.xml・robots.txt の自動生成を実装する。検索エンジンのクロール・インデックスを促進し、新規ユーザー獲得の導線を強化する。

**対応要件（Requirement 17 AC）:**
- AC 9: 企業一覧ページ・案件一覧ページを提供し、エリアや職種でのフィルタリングができる
- AC 6: sitemap.xml が自動生成・更新され、検索エンジンにクロールされる
- AC 7: 企業・案件の公開・更新・削除に応じてページが自動的に追加・更新・削除される（sitemap 連動）
- AC 10: モバイルフレンドリーなレスポンシブデザインとする

## 非ゴール

- 企業・案件の詳細ページ実装（Task 37-38 で実装済み前提）
- 公開サイト基盤（ヘッダー・フッター・ISR 設定）の実装（Task 36 で実装済み前提）
- フルテキスト検索・高度な検索条件（報酬範囲・作業期間フィルタ等）
- ページネーションの rel=prev/next（Google は非推奨化済み）
- OGP 画像の動的生成
- GA4 トラッキング設定
- 多言語対応

## 関連する過去plan

- `2026-03-14_public-seo-foundation.md` — Task 36: SEO 基盤（`(public)` ルートグループ、ミドルウェア、共通レイアウト）
- `2026-03-14_company-public-page.md` — Task 37: 企業紹介ページ（データ取得、JSON-LD）
- `2026-03-14_project-public-page.md` — Task 38: 案件紹介ページ（データ取得、JSON-LD）
- `2026-03-13_task17-project-search-browse.md` — 案件検索（認証済みユーザー向け、フィルタ設計参考）
- `2026-03-13_task18-company-user-search.md` — 企業・ユーザー検索（認証済みユーザー向け、参考）

## 前提条件・制約

1. **Task 36-38 完了が前提**: `(public)` ルートグループ、共通レイアウト（PublicHeader/PublicFooter）、PublicPageWrapper、企業・案件詳細ページが存在すること。現時点では未実装（`src/app/(public)/` は存在しない）
2. prefix ID 移行済み（`cmp_xxx`, `prj_xxx`）
3. 企業 `address` と案件 `location` はフリーテキスト（構造化された state/city フィールドなし）
   - エリアフィルタは都道府県名でのテキストマッチ（ILIKE）で実現
4. `users.job_category` と `projects.required_job_categories[]` もフリーテキスト
   - 定義済み職種リストでフィルタ UI を構成し、完全一致 or ILIKE で検索
5. 既存 `src/app/projects/page.tsx`（認証済み自社案件一覧）と `/projects` URL が競合
   - 案件一覧は既存ページのデュアルモード化で対応（Task 36 のプロジェクト詳細と同パターン）
6. 環境変数 `NEXT_PUBLIC_BASE_URL` が設定済み（sitemap の URL 生成に使用）
7. `src/lib/companies/public.ts` と `src/lib/projects/public.ts` は Task 37-38 で作成予定だが、現時点では未存在。一覧取得関数は本タスクで追加する

## 設計方針

### 採用案

#### 企業一覧ページ (`/companies`)

- `src/app/(public)/companies/page.tsx` に新規作成
- `(public)` ルートグループ内のため PublicHeader/PublicFooter が共通レイアウトから自動適用
- 既存 `/company`（単数形、企業管理）とは URL 競合なし
- ミドルウェア: `isPublicRoute()` に `/companies` 完全一致（末尾スラッシュ含む）を追加
- ISR: `revalidate = 3600`（1時間）

#### 案件一覧ページ (`/projects`)

- 既存 `src/app/projects/page.tsx` をデュアルモード化
- 現状の動作:
  ```typescript
  // 現在のコード（認証必須、自社案件のみ表示）
  const user = await getCurrentUser()
  if (!user || !user.phone_verified || !user.company_id) {
    redirect('/auth/login')
  }
  // → 自社案件を取得して ProjectList で表示
  ```
- 改修後:
  - 未認証時: `PublicPageWrapper` でラップした公開一覧ビュー（全公開案件、フィルタ付き、CTA ボタン）
  - 認証時: 既存の自社案件一覧 UI をそのまま維持（変更なし）
- ミドルウェア: `isPublicRoute()` に `/projects` 完全一致（末尾スラッシュ含む）を追加
  - `/projects/new`, `/projects/search` 等は PROTECTED_ROUTES の prefix マッチで引き続き保護

#### 公開データ取得の権限設計

- 全ての公開データ取得は `createAdminClient()`（service role key）で行う
- RLS に anon 用ポリシーは追加しない（既存ポリシーへの影響を避けるため）
- admin client 使用時は `select` で公開許可フィールドのみ明示指定（`select('*')` 禁止）
- この方針は Task 36-38 と同一

#### エリアフィルタ

- 47都道府県の定数リストを `src/lib/constants/areas.ts` に定義
- SQL: `address ILIKE '%東京都%'`（企業）/ `location ILIKE '%東京都%'`（案件）
- 都道府県名は接尾辞（都/道/府/県）を含む完全名で定義（「京都」「東京」の誤マッチ防止）
- UI: ドロップダウンセレクト（「全エリア」+ 都道府県選択）
- クエリパラメータ: `?area=東京都`

#### 職種フィルタ

- 建設業の主要職種リストを `src/lib/constants/job-categories.ts` に定義
- 企業一覧: 所属ユーザーの `job_category` で ILIKE マッチし、該当する企業 ID を取得 → 企業を IN フィルタ
  - 実装: 2ステップクエリ（ユーザー → 企業）。ISR キャッシュで DB 負荷は許容範囲
- 案件一覧: `required_job_categories` 配列の `@>` (contains) 演算子で完全一致
- UI: ドロップダウンセレクト（「全職種」+ 主要職種選択）
- クエリパラメータ: `?category=電気工事`

#### ページネーション

- オフセットベース（`?page=1`）、1ページ 20件
- Server Component でサーバーサイド処理
- 「前へ」「次へ」+ ページ番号リンク

#### sitemap.xml

- `src/app/sitemap.ts` で動的生成（Next.js Metadata API）
- 含む URL:
  - 静的ページ: `/`（ホーム）, `/companies`（企業一覧）, `/projects`（案件一覧）
  - 動的ページ: 全 `active` 企業の `/companies/{id}`, 全 `published` 案件の `/projects/{id}`
- `lastModified`: 各エントリの `updated_at`
- `changeFrequency`: 静的ページ = `'daily'`, 企業詳細 = `'weekly'`, 案件詳細 = `'daily'`
- `priority`: ホーム = 1.0, 一覧 = 0.8, 詳細 = 0.6
- 大量データ時: `generateSitemaps()` で分割（sitemap index 対応）
  - 閾値: 5,000 URL 超で分割を検討（sitemap 上限 50,000）

#### robots.txt

- `src/app/robots.ts` で生成（Next.js Metadata API）
- Allow: `/`
- Disallow: `/api/`, `/company/`, `/profile/`, `/messages/`, `/notifications/`, `/settings/`, `/dashboard/`, `/admin/`, `/auth/`, `/search/`
- Sitemap: `{BASE_URL}/sitemap.xml`

### 見送った案

1. **パスベースのエリアフィルタ**（`/companies/area/tokyo`）
   - 却下理由: address がフリーテキストで都道府県の正確な抽出が保証できない。クエリパラメータの方が柔軟。Google はクエリパラメータもインデックス可能

2. **別 URL での案件一覧**（`/browse/projects`）
   - 却下理由: SEO 上 `/projects` が最もクリーンで直感的。デュアルモード化で技術的に解決可能

3. **DB から職種リストを動的取得**
   - 却下理由: フリーテキストの表記ゆれ（「電気工事」「電気工事士」等）で不整合が発生。定義済みリストの方が UI・SEO ともに安定

4. **静的サイトマップ**（`public/sitemap.xml`）
   - 却下理由: 企業・案件の追加・更新・削除に連動して自動更新が必要（AC 6, AC 7）。動的生成が必須

5. **`(public)` ルートグループでの案件一覧ページ**
   - 却下理由: `src/app/projects/page.tsx` と `src/app/(public)/projects/page.tsx` は同一 URL `/projects` に解決され、Next.js App Router でビルドエラーが発生する。既存ページのデュアルモード化が正解

## 影響範囲

### 新規作成ファイル

| ファイル | 内容 |
|---------|------|
| `src/lib/constants/areas.ts` | 47都道府県定数リスト |
| `src/lib/constants/job-categories.ts` | 建設業主要職種定数リスト |
| `src/app/(public)/companies/page.tsx` | 企業一覧ページ（Server Component） |
| `src/components/public/CompanyListCard.tsx` | 企業カード（一覧用） |
| `src/components/public/ProjectListCard.tsx` | 案件カード（一覧用） |
| `src/components/public/ListingFilters.tsx` | フィルタ UI（Client Component） |
| `src/components/public/Pagination.tsx` | ページネーション UI |
| `src/app/sitemap.ts` | 動的 sitemap.xml 生成 |
| `src/app/robots.ts` | robots.txt 生成 |
| テストファイル（複数） | ユニット・統合テスト |

### 既存ファイル変更

| ファイル | 変更内容 |
|---------|---------|
| `src/middleware.ts` | `isPublicRoute()` に `/companies`, `/projects` 一覧ルート追加 |
| `src/app/projects/page.tsx` | デュアルモード化（未認証時は公開一覧ビュー） |
| `src/lib/companies/public.ts` | 企業一覧取得関数 `getPublicCompanyList()` 追加（Task 37 で作成済み前提） |
| `src/lib/projects/public.ts` | 案件一覧取得関数 `getPublicProjectList()` 追加（Task 38 で作成済み前提） |

### 変更なし（参照のみ）

- `src/components/public/PublicHeader.tsx` — ナビリンクは `/companies`, `/projects` が設定済み前提（Task 36）
- `src/components/public/PublicPageWrapper.tsx` — 案件一覧の公開ビューでラップに使用
- `src/lib/supabase/admin.ts` — admin client
- `src/lib/id.ts` — ID バリデーション
- `src/lib/projects/search.ts` — `parseCompensationAmount()` 等の既存ヘルパー参照

計: 新規 ~10 ファイル + 修正 4 ファイル = ~14 ファイル

## 分割判断

推定 14 ファイル、9 ステップ → **7 ステップ以上のため分割必須**

### サブタスク分割

**39-1: 一覧ページ（データ取得 + UI + ページ）**
- 定数定義（都道府県・職種）
- データ取得関数（企業一覧・案件一覧）
- UI コンポーネント（カード・フィルタ・ページネーション）
- 企業一覧ページ
- 案件一覧ページ（デュアルモード）
- ミドルウェア更新
- テスト
- 推定: ~12 ファイル、6 ステップ

**39-2: サイトマップ・robots.txt**
- sitemap.ts（動的生成、企業・案件の追加・更新・削除連動）
- robots.ts
- テスト
- 推定: ~4 ファイル、3 ステップ

## 実装ステップ（全体）

### Phase 1: サブタスク 39-1（一覧ページ）

#### Step 1: 定数定義 + データ取得レイヤー 【コミットポイント】

**定数ファイル作成:**
- `src/lib/constants/areas.ts`:
  - 47都道府県を `{ value: '東京都', label: '東京都' }` 形式の配列で定義
  - 地方ごとにグルーピング（北海道・東北・関東...）しオプショナルなラベル付き
  - 接尾辞（都/道/府/県）を含む完全名で定義
- `src/lib/constants/job-categories.ts`:
  - 建設業の主要職種を定義: 大工、電気工事、配管工、塗装、鉄筋工、型枠工、内装工、土木工事、足場工、解体工事、設備工事、左官、防水工事、外構工事、その他
  - `{ value: '電気工事', label: '電気工事' }` 形式

**データ取得関数追加:**
- `src/lib/companies/public.ts` に `getPublicCompanyList()` 追加:
  - 引数: `{ area?: string, category?: string, page: number, limit: number }`
  - `status = 'active'` フィルタ
  - area フィルタ: `address ILIKE '%{area}%'`
  - category フィルタ: 2ステップクエリ
    1. `users` テーブルから `job_category ILIKE '%{category}%'` の `company_id` を DISTINCT 取得
       - `job_category` が NULL のユーザーはスキップ（ILIKE マッチしないため自然除外）
       - `users` テーブルに退会/無効フラグはないため除外条件は不要（将来追加された場合は対応）
    2. `companies` テーブルを上記 ID で IN フィルタ
  - select: 公開許可フィールドのみ（`id, name, address, strengths, specialties, logo_url, average_rating, identity_verification_status, anti_social_check_status, referral_badge, updated_at`）
  - ソート: `average_rating DESC, updated_at DESC`
  - ページネーション: offset (`(page - 1) * limit`) + limit
  - 返却: `{ items: CompanyPublicResponse[], totalCount: number }`
  - totalCount 取得: 同一フィルタ条件で `select('id', { count: 'exact', head: true })` を発行（フィルタ後の件数と一致させるため、メインクエリと同じ WHERE 条件を適用する）

- `src/lib/projects/public.ts` に `getPublicProjectList()` 追加:
  - 引数: `{ area?: string, category?: string, page: number, limit: number }`
  - `status = 'published'` フィルタ
  - 投稿企業の `status = 'active'` もフィルタ（`companies!inner` JOIN + `status.eq('active')`）
  - area フィルタ: `location ILIKE '%{area}%'`
  - category フィルタ: `required_job_categories @> ['{category}']`（contains 演算子）
  - select: 公開許可フィールドのみ（`id, title, description, location, start_date, end_date, compensation, required_job_categories, required_headcount, status, created_at, company:companies!inner(id, name, logo_url, average_rating)`）
  - ソート: `created_at DESC`（新着順）
  - ページネーション: offset + limit
  - 返却: `{ items: PublicProjectListItem[], totalCount: number }`

#### Step 2: 共通 UI コンポーネント 【コミットポイント】

- `src/components/public/CompanyListCard.tsx`:
  - 企業名、所在地、得意分野（truncate）、平均評価（星表示）、バッジ（本人確認/反社/紹介）
  - `/companies/{id}` へのリンク
  - レスポンシブ（モバイル: 1列、デスクトップ: 2〜3列グリッド）

- `src/components/public/ProjectListCard.tsx`:
  - 案件名、勤務地、期間（YYYY/MM/DD 形式）、報酬、必要職種バッジ
  - 投稿企業名（小さく表示）
  - `/projects/{id}` へのリンク
  - レスポンシブ

- `src/components/public/ListingFilters.tsx`（`'use client'`）:
  - エリアドロップダウン（`areas.ts` から選択肢生成）
  - 職種ドロップダウン（`job-categories.ts` から選択肢生成）
  - フィルタ適用時: `useRouter().push()` で URL クエリパラメータを更新
  - **フィルタ変更時は `page` パラメータを 1 にリセット**（既存の他のフィルタ値は保持）
  - フィルタクリアボタン（全パラメータを削除してベースパスに戻す）
  - props: `currentArea?: string, currentCategory?: string, basePath: string`

- `src/components/public/Pagination.tsx`:
  - 前へ/次へリンク + ページ番号（最大 7 ページ表示、省略記号付き）
  - Server Component（`<Link>` ベース）
  - props: `currentPage: number, totalPages: number, basePath: string, searchParams: Record<string, string>`

#### Step 3: 企業一覧ページ 【コミットポイント】

- `src/app/(public)/companies/page.tsx`:
  - Server Component
  - `generateMetadata`: `title: "企業一覧 | 建設円陣"`, `description: "建設業界の企業一覧。エリアや職種で検索できます。"`
  - `searchParams` から `area`, `category`, `page` を取得・バリデーション
    - **不正値の処理ルール:**
      - `area` が定数リストに存在しない値 → 無視（全エリア扱い）
      - `category` が定数リストに存在しない値 → 無視（全職種扱い）
      - `page` が 0/負数/NaN → 1 にクランプ
      - `page` が総ページ数超 → 最終ページにクランプ（空結果を返さない）
  - `getPublicCompanyList()` でデータ取得
  - CompanyListCard でグリッド表示
  - ListingFilters（上部） + Pagination（下部）
  - ISR: `export const revalidate = 3600`
  - 0件時: 「条件に一致する企業が見つかりませんでした」+ フィルタクリアリンク

#### Step 4: 案件一覧ページ（デュアルモード化） 【コミットポイント】

- `src/app/projects/page.tsx` 修正:
  - **具体的な変更箇所:**
    1. `getCurrentUser()` の結果による分岐を変更:
       - Before: `if (!user || !user.phone_verified || !user.company_id) { redirect('/auth/login') }`
       - After: `const user = await getCurrentUser()` の結果が null/未認証の場合はリダイレクトせず公開ビューへ分岐
    2. 未認証時の表示（公開一覧ビュー）:
       - `PublicPageWrapper` でラップ
       - `searchParams` から `area`, `category`, `page` を取得
       - `searchParams` から `area`, `category`, `page` を取得・バリデーション（Step 3 と同じ不正値処理ルール）
       - `getPublicProjectList()` でデータ取得
       - ProjectListCard でグリッド表示
       - ListingFilters + Pagination
       - CTA ボタン（「無料で登録して応募する」→ `/auth/login`）
    3. `generateMetadata` の認証切替:
       - `getCurrentUser()` の結果で分岐
       - 未認証時: `title: "案件一覧 | 建設円陣"`, `description: "建設業界の案件一覧..."`
       - 認証時: `title: "自社案件一覧 | 建設円陣"`（既存メタデータを維持）
    4. 認証時: 既存の自社案件一覧 UI をそのまま維持（変更なし）
  - ISR は使えない（`getCurrentUser()` で cookies を読むため dynamic rendering）
  - **公開ビューのキャッシュ戦略:**
    - `unstable_cache` を使用し、`area/category/page` の組み合わせをキャッシュキーとする
    - revalidate: 3600（1時間）
    - tag: `['public-projects-list']`（将来的に on-demand revalidation で使用）

#### Step 5: ミドルウェア更新 【コミットポイント】

- `isPublicRoute()` に追加:
  ```typescript
  // 公開一覧ページ
  if (pathname === '/companies' || pathname === '/companies/') return true
  if (pathname === '/projects' || pathname === '/projects/') return true
  ```
- `/projects/new`, `/projects/search` は PROTECTED_ROUTES の `/projects` prefix マッチで保護
  - ただし `isPublicRoute()` チェックが `isProtectedRoute()` より先に実行されるため:
    - `/projects` → `isPublicRoute` で true → 公開 ✓
    - `/projects/new` → `isPublicRoute` で false → `isProtectedRoute` で true → 保護 ✓
    - `/projects/search` → 同上 ✓
- **注意**: `src/app/(public)/companies/page.tsx` は `(public)` ルートグループ内だが、ミドルウェアが URL ベースで判定するため `/companies` のルール追加は必須
- フィルタ付きアクセス（`/companies?area=東京都`）: `pathname` にクエリパラメータは含まれないため完全一致判定で問題なし

#### Step 6: テスト・検証 【コミットポイント】

- **ユニットテスト**:
  - `getPublicCompanyList`: フィルタ（エリア・職種）、ページネーション、ソート、active のみ
  - `getPublicProjectList`: フィルタ（エリア・職種）、ページネーション、ソート、published のみ
  - 定数ファイル: 47都道府県の数、接尾辞の網羅
- **コンポーネントテスト**:
  - CompanyListCard / ProjectListCard: 表示項目、リンク先
  - ListingFilters: フィルタ選択時の URL パラメータ更新
  - Pagination: ページ番号表示、前へ/次へリンク生成
- **統合テスト**:
  - 未認証で `/companies` → 200（公開一覧表示）
  - 未認証で `/projects` → 200（公開一覧表示）
  - 未認証で `/projects/new` → 認証リダイレクト（保護維持）
  - 未認証で `/projects/search` → 認証リダイレクト（保護維持）
  - 認証済みで `/projects` → 既存の自社案件一覧 UI（回帰テスト）
  - フィルタ適用時のデータ絞り込み確認
  - フィルタ変更時に `page` が 1 に戻ること
  - 不正クエリパラメータ（定数外の area、負数の page 等）で安全にフォールバックすること
  - 0件時の表示
- lint / type-check 通過

### Phase 2: サブタスク 39-2（サイトマップ・robots.txt）

#### Step 7: sitemap.ts 【コミットポイント】

- `src/app/sitemap.ts` 作成:
  ```typescript
  import type { MetadataRoute } from 'next'

  export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
    // 静的ページ
    const staticPages = [
      { url: `${baseUrl}/`, lastModified: new Date(), changeFrequency: 'daily', priority: 1.0 },
      { url: `${baseUrl}/companies`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
      { url: `${baseUrl}/projects`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    ]
    // 動的ページ: active 企業
    const companies = await getActiveCompaniesForSitemap() // id, updated_at のみ取得
    const companyPages = companies.map(c => ({
      url: `${baseUrl}/companies/${c.id}`,
      lastModified: new Date(c.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    }))
    // 動的ページ: published 案件
    const projects = await getPublishedProjectsForSitemap() // id, updated_at のみ取得
    const projectPages = projects.map(p => ({
      url: `${baseUrl}/projects/${p.id}`,
      lastModified: new Date(p.updated_at),
      changeFrequency: 'daily' as const,
      priority: 0.6,
    }))
    return [...staticPages, ...companyPages, ...projectPages]
  }
  ```
- sitemap 用データ取得ヘルパー（同ファイルまたは lib に配置）:
  - `getActiveCompaniesForSitemap()`: `select('id, updated_at').eq('status', 'active')`
  - `getPublishedProjectsForSitemap()`: `select('id, updated_at').eq('status', 'published')`
- 大量データ対応:
  - 初期は単一 sitemap。取得時に `limit(50000)` を設定（sitemap 上限）
  - 5,000 URL 超えた場合は `generateSitemaps()` で分割を検討（判断基準: sitemap レスポンスが 10MB 超、または URL 数が 50,000 に近づいた場合）
  - 現時点ではサービス初期のためデータ量は少ない想定。分割は将来タスク

#### Step 8: robots.ts 【コミットポイント】

- `src/app/robots.ts` 作成:
  ```typescript
  import type { MetadataRoute } from 'next'

  export default function robots(): MetadataRoute.Robots {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://enjine.app'
    return {
      rules: {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/company/', '/profile/', '/messages/', '/notifications/', '/settings/', '/dashboard/', '/admin/', '/auth/', '/search/'],
      },
      sitemap: `${baseUrl}/sitemap.xml`,
    }
  }
  ```

#### Step 9: テスト・検証 【コミットポイント】

- **ユニットテスト**:
  - sitemap: 静的 URL の存在、動的 URL のフォーマット、`lastModified` の型
  - robots: Allow/Disallow ルール、Sitemap URL
- **統合テスト**:
  - `/sitemap.xml` にアクセスして XML レスポンス確認
  - sitemap に active 企業・published 案件が含まれること
  - sitemap に非公開企業・非公開案件が含まれないこと
  - `/robots.txt` にアクセスしてレスポンス確認
  - Disallow ルールに保護対象ルートが含まれること
- lint / type-check 通過

## リスクとロールバック

| リスク | 影響 | 対策 |
|--------|------|------|
| Task 36-38 未実装 | 前提コンポーネント・データ取得関数が存在しない | 依存タスク完了を確認してから着手。一覧ページのデータ取得関数は本タスクで追加するため、ファイル自体は先に作成可能 |
| エリアフィルタの精度 | フリーテキスト address に都道府県名が含まれないケースがある | ILIKE マッチで対応。マッチしないデータは「全エリア」で表示。将来的に構造化フィールド追加を検討 |
| `/projects` 一覧の公開による情報漏洩 | 認証不要で案件が閲覧可能に | `status = 'published'` のみ表示。`rejection_reason`, `created_by_user_id` 等の非公開フィールドは select から除外 |
| ミドルウェア変更で既存ルートが壊れる | `/projects/new` 等が公開される | `isPublicRoute()` は完全一致（`/projects` のみ）。`/projects/new` は prefix マッチで保護維持。テストで回帰確認 |
| sitemap が大量 URL で重くなる | レスポンス遅延 | Next.js 内蔵の sitemap キャッシュ + ISR revalidate で対応。5,000超で分割（将来） |
| 案件一覧のデュアルモードで ISR が使えない | 毎リクエスト SSR でパフォーマンス低下 | `unstable_cache` or fetch cache でデータ取得をキャッシュ。致命的ではない |
| 職種フィルタの contains 演算子でのマッチ漏れ | フリーテキストの表記ゆれでフィルタが機能しない | 定義済みリストと DB 値の一致率を確認。初期は完全一致、不十分なら ILIKE に切替 |

**ロールバック:** git revert で全変更を戻せる。DB スキーマ変更・マイグレーションなし。

## テスト計画

### ユニットテスト

1. **データ取得** (`companies/public.test.ts`, `projects/public.test.ts`)
   - フィルタ（エリア・職種）の正常動作
   - ページネーション（offset, limit, totalCount）
   - ソート順の確認
   - `active` / `published` のみ返却
   - 無効なフィルタ値（空文字、不正文字列）の処理

2. **定数** (`constants/areas.test.ts`, `constants/job-categories.test.ts`)
   - 47都道府県の数
   - 全て接尾辞（都/道/府/県）を含むこと
   - 重複がないこと

3. **sitemap** (`sitemap.test.ts`)
   - 静的 URL（`/`, `/companies`, `/projects`）の存在
   - 動的 URL のフォーマット（prefix ID 含む）
   - 非公開エントリが含まれないこと

4. **robots** (`robots.test.ts`)
   - Disallow ルールの網羅
   - Sitemap URL のフォーマット

### コンポーネントテスト

- CompanyListCard: 表示項目、バッジ表示、リンク先
- ProjectListCard: 表示項目、期間フォーマット、リンク先
- ListingFilters: ドロップダウン選択肢、URL パラメータ更新
- Pagination: ページ番号表示、前へ/次へリンク生成、境界値（1ページ目で「前へ」非表示等）

### 統合テスト

- 未認証で `/companies` → 200（公開一覧）
- 未認証で `/projects` → 200（公開一覧）
- 未認証で `/projects/new` → 認証リダイレクト
- 認証済みで `/projects` → 既存の自社案件一覧
- `/sitemap.xml` → XML レスポンス
- `/robots.txt` → テキストレスポンス
- lint / type-check 通過

## codex-delegate レビュー結果（2026-03-14）

**Verdict: NEEDS WORK → 修正済み**

指摘と対応:
1. ✅ 公開データ取得の権限設計（RLS vs admin client）→ 設計方針に「公開データ取得の権限設計」セクション追加。`createAdminClient()` 使用を明記
2. ✅ `totalCount` のフィルタ一致 → Step 1 に同一フィルタ条件で count クエリを発行する手順を明記
3. ✅ `generateMetadata` の認証切替 → Step 4 に認証状態による分岐を具体化
4. ✅ ListingFilters のフィルタ変更時に page リセット → Step 2 に明記
5. ✅ 企業職種フィルタの NULL/除外条件 → Step 1 に `job_category` NULL 時の自然除外と退会フラグ不存在を明記
6. ✅ 不正パラメータの処理（定数外 area/category、不正 page）→ Step 3 にバリデーションルールを追加
7. ✅ `/projects` 公開ビューの `unstable_cache` 戦略 → Step 4 にキャッシュキー・revalidate・tag を明記
8. ✅ テストに不正クエリフォールバック追加 → Step 6 テスト計画に追加
9. ✅ sitemap 大量データの判断基準 → Step 7 に閾値・判断基準を明文化

## 未決事項

1. **Task 36-38 の実装完了タイミング** — 本タスクの着手条件。未完了なら着手しない
2. **フィルタの組み合わせ** — エリア + 職種の AND 条件で動作確認必要
3. **一覧ページの初期ソート順** — 企業: 評価順、案件: 新着順。運用後にユーザーフィードバックで調整
4. **sitemap の revalidate 間隔** — Next.js デフォルトのキャッシュ戦略に従う。明示的に設定が必要か実装時に確認
5. **大量データ時のパフォーマンス** — 企業・案件が数千件超の場合の sitemap 分割タイミング
6. **`NEXT_PUBLIC_BASE_URL` 未設定時のフォールバック** — sitemap/robots で必須。未設定時は `https://enjine.app` をデフォルトとするか、ビルドエラーとするか（Task 36 の方針に従う）
