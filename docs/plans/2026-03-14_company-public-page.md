# Task 37: 企業紹介ページ自動生成

## 背景/目的

要件17「公開Webサイト（SEO・集客用）」の一部として、本登録済み企業ごとに公開紹介ページを自動生成する。検索エンジンからの流入を獲得し、新規ユーザー登録を促進する。

表示項目：企業名、所在地、得意分野、強み・こだわり、認証バッジ、評価・レビュー、所属ユーザーの職種・保有資格。各ページにメタタグ（title/description/OGP）、構造化データ（JSON-LD: Organization）、CTAボタンを設置する。

## 非ゴール

- Task 36（SEO基盤）のスコープ：`(public)` ルートグループ作成、共通レイアウト（ヘッダー・フッター）、ISR基盤設定
- Task 38（案件紹介ページ）、Task 39（一覧ページ・サイトマップ）
- OGP画像の動的生成（将来タスク）
- 企業データの編集・管理機能（既存 Task 8-9 で実装済み）
- 多言語対応

## 関連する過去plan

- `2026-03-13_task8-company-crud-api.md` — 企業CRUD API（companies テーブル・エンドポイント設計）
- `2026-03-13_task9-company-management-ui.md` — 企業管理UI
- `2026-03-13_task18-company-user-search.md` — 企業・ユーザー検索（CompanyPublicResponse 定義元）
- `2026-03-14_task30-review-rating.md` — レビュー・評価機能（reviews テーブル・average_rating トリガー）
- `2026-03-12_phase1-foundation.md` — `(public)/` ルートグループの言及あり

## 前提条件・制約

1. **Task 36（SEO基盤）が先行実装済みであること** — `(public)` ルートグループ、共通レイアウト（ヘッダー・フッター・CTA）、ISR設定が存在する前提
2. Prefix ID 移行済み（企業ID: `cmp_` プレフィックス）
3. 公開対象は `status = 'active'`（本登録済み）の企業のみ
4. 既存インターフェース活用：`CompanyPublicResponse`、`UserPublicResponse`、`ReviewListItemResponse`
5. 動的ルートのslug名は既存規約に従い `[id]` を使用
6. SQLテーブル名・カラム名は既存スキーマに準拠（`companies`, `users`, `reviews` テーブル）
7. **`NEXT_PUBLIC_BASE_URL` 環境変数が設定済みであること** — OGP の `og:url` や JSON-LD の `url` フィールドに使用。未設定時はビルド/テストで失敗させる

## 設計方針

### 採用案：Server Component + generateMetadata + ISR

**理由：**
- Next.js App Router の標準パターンで、SEOに最適
- `generateMetadata()` で動的メタタグ・OGPを生成（SSR時にHTMLに埋め込まれる）
- JSON-LDは `<script type="application/ld+json">` としてページ内に埋め込み
- ISR（`revalidate`）でビルド不要の定期再生成、Task 36 の基盤設定を利用
- `generateStaticParams()` で主要企業ページを事前生成

**データ取得戦略：**
- Server Component から Supabase admin client で直接取得（APIルート経由不要）
- 1ページにつき3クエリ：企業本体、所属メンバー（職種・資格）、レビュー一覧
- RLSバイパス（admin client）で公開データのみ `select` する

### 見送った案

1. **APIルート経由でデータ取得** — Server Component で直接DBアクセスする方が効率的。公開ページに認証不要なため、既存の認証付きAPIを経由する意味がない。
2. **Client Component でクライアントサイドフェッチ** — SEO目的のページなのでSSRが必須。クライアントサイドレンダリングでは検索エンジンにコンテンツが見えない。
3. **slug に企業名スラッグを使用**（例: `/companies/tanaka-construction`）— 企業名変更時のリダイレクト管理が複雑。prefix ID（`cmp_xxx`）の方がシンプルで一意性が保証される。将来的にスラッグ対応する場合は別途カラム追加で対応可能。

### JSON-LD 構造（Organization スキーマ）

- `aggregateRating` のソース：`companies.average_rating`（トリガーで自動更新）+ `reviewCount`（reviews テーブルの COUNT）
- **レビュー0件の場合：`aggregateRating` と `review` プロパティを丸ごと省略**（Google のガイドライン準拠）
- `description`/`knowsAbout` は null の場合省略

```json
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "企業名",
  "url": "{BASE_URL}/companies/{id}",
  "address": {
    "@type": "PostalAddress",
    "addressLocality": "所在地"
  },
  "description": "強み・こだわり（null時は省略）",
  "knowsAbout": ["得意分野（null時は省略）"],
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": 4.5,
    "reviewCount": 12,
    "bestRating": 5,
    "worstRating": 1
  },
  "review": [
    {
      "@type": "Review",
      "author": { "@type": "Organization", "name": "レビュー企業名" },
      "reviewRating": { "@type": "Rating", "ratingValue": 5, "bestRating": 5, "worstRating": 1 },
      "reviewBody": "コメント"
    }
  ]
}
```

### メタタグ設計

- `BASE_URL` は `process.env.NEXT_PUBLIC_BASE_URL` から取得
- `specialties`/`strengths` が null の場合、該当部分を省略してフォールバック description を生成

```
title: "{企業名} | 建設円陣"
description: "{企業名}（{所在地}）の企業情報。得意分野：{specialties}。{strengths の先頭80文字}"
         → specialties が null: "{企業名}（{所在地}）の企業情報。"
         → strengths も null: "{企業名}（{所在地}）の企業情報。建設円陣で詳細を確認できます。"
og:title: 同上
og:description: 同上
og:type: "website"
og:url: "{BASE_URL}/companies/{id}"
og:image: "{logo_url}" （null時は省略、将来的にデフォルトOGP画像を設定）
og:site_name: "建設円陣"
```

## 影響範囲

### 新規作成ファイル

| ファイル | 内容 |
|---------|------|
| `src/lib/companies/public.ts` | 公開企業データ取得（企業+メンバー+レビュー） |
| `src/lib/seo/company.ts` | 企業ページ用メタデータ・JSON-LDビルダー |
| `src/app/(public)/companies/[id]/page.tsx` | 企業紹介ページ（Server Component） |
| `src/app/(public)/companies/[id]/__tests__/page.test.tsx` | ページコンポーネントテスト |
| `src/lib/companies/__tests__/public.test.ts` | データ取得ユニットテスト |
| `src/lib/seo/__tests__/company.test.ts` | SEOヘルパーユニットテスト |

### 既存ファイル変更

| ファイル | 変更内容 |
|---------|---------|
| `src/lib/companies/helpers.ts` | `CompanyPublicResponse` に `reviewCount` フィールド追加、`companyRowToPublicResponse()` シグネチャ変更 |

### 変更なし（参照のみ）

- `src/lib/users/helpers.ts` — `UserPublicResponse` インターフェース
- `src/lib/reviews/helpers.ts` — `ReviewListItemResponse` インターフェース
- `src/lib/supabase/admin.ts` — admin client
- `src/lib/id.ts` — `isValidPrefixedId()` バリデーション

## 実装ステップ

### Step 1: 公開企業データ取得レイヤー + helpers.ts 更新 【コミットポイント】

**helpers.ts 更新：**
- `CompanyPublicResponse` に `reviewCount: number` を追加
- `companyRowToPublicResponse()` のシグネチャを `(row: CompanyRow, reviewCount: number)` に変更

**`src/lib/companies/public.ts` を作成：**

- `getPublicCompany(id: string)` — 企業データ取得（`status = 'active'` フィルタ）+ レビュー件数を COUNT で取得し `reviewCount` に統合して返却。`average_rating` は `companies.average_rating`（トリガー更新値）を使用
- `getCompanyMembers(companyId: string)` — 所属ユーザー取得（`job_category`, `qualifications` のみ select）
- `getCompanyReviews(companyId: string, limit = 20)` — レビュー一覧取得（最新順、上限20件）。レビュアー企業名を join で取得

ID バリデーション：`isValidPrefixedId(id, 'cmp')` で不正IDを早期リジェクト。不正な場合は `null` を返却。

**404 分岐フロー（page.tsx で使用）：**
1. `isValidPrefixedId(id, 'cmp')` が false → `notFound()`
2. `getPublicCompany(id)` が null（未存在 or 非 active）→ `notFound()`

ユニットテスト：`src/lib/companies/__tests__/public.test.ts`

### Step 2: SEOヘルパー（メタデータ・JSON-LD） 【コミットポイント】

**前提：`NEXT_PUBLIC_BASE_URL` 環境変数の取得**
- `getBaseUrl()` ヘルパーを作成。`process.env.NEXT_PUBLIC_BASE_URL` を返し、未設定時は `throw Error` で即座に失敗させる

**`src/lib/seo/company.ts` を作成：**

- `buildCompanyMetadata(company, baseUrl)` — `Metadata` オブジェクト生成（title, description, openGraph, alternates）
  - `specialties`/`strengths` が null の場合のフォールバック description 生成ロジックを含む
- `buildCompanyJsonLd(company, members, reviews, baseUrl)` — Organization JSON-LD オブジェクト生成
  - `reviewCount === 0` の場合は `aggregateRating`/`review` を省略
  - `strengths` null → `description` 省略、`specialties` null → `knowsAbout` 省略

ユニットテスト：`src/lib/seo/__tests__/company.test.ts`

### Step 3: 企業紹介ページ実装 【コミットポイント】

`src/app/(public)/companies/[id]/page.tsx` を作成：

- `generateMetadata({ params })` — Step 2 のヘルパーを使用
- `generateStaticParams()` — active 企業を `updated_at DESC` で最大100件返却（ビルド時間制御）。それ以外はISRでオンデマンド生成
- `export const revalidate = 3600` — 1時間ごとに再生成（Task 36 の基盤設定に従う）
- `export const dynamicParams = true` — generateStaticParams に含まれないIDもオンデマンドで生成
- **404 分岐：** `generateMetadata` と `Page` の両方で、不正ID/未存在/非activeの場合に `notFound()` を呼び出す
- ページコンポーネント：
  - 企業基本情報セクション（名前、所在地、得意分野、強み・こだわり）
    - `specialties`/`strengths` が null の場合はセクション自体を非表示
  - バッジセクション（本人確認済み、反社チェック済み、紹介バッジ）
  - 評価セクション（平均評価、レビュー数、レビュー一覧）
    - レビュー0件の場合：「まだレビューはありません」表示
  - メンバーセクション（職種・資格の集計表示）
    - 表示形式：職種別にグループ化し件数を表示（例：「電気工事士 3名、管工事施工管理技士 2名」）
    - 資格は全メンバーの資格をユニーク化してリスト表示
    - メンバー0名 or 全員 `job_category` null の場合はセクション非表示
    - **個人名は表示しない**（プライバシー保護）
  - CTAセクション（「アプリで詳細を見る」「無料で登録する」ボタン）
  - JSON-LD `<script>` タグ埋め込み

### Step 4: 統合テスト 【コミットポイント】

ページコンポーネントテスト：`src/app/(public)/companies/[id]/__tests__/page.test.tsx`
- 正常レンダリング（全セクション表示確認）
- 存在しない企業ID → 404（`notFound()`）
- 非 active 企業 → 404
- 不正なID形式（`cmp_` プレフィックスなし）→ 404
- `specialties`/`strengths` null 時のフォールバック表示
- レビュー0件時の表示
- メンバー0名時のセクション非表示
- CTA ボタンのリンク先確認
- JSON-LD script タグの存在・構造確認

### Step 5: セルフレビュー・検証 【コミットポイント】

- lint / type-check 通過確認
- テスト全通過確認
- diff 通読（デバッグコード残存、スコープクリープ確認）
- JSON-LD バリデーション（Google Rich Results Test 形式準拠確認）
- メタタグ出力確認

## リスクとロールバック

| リスク | 対策 |
|--------|------|
| Task 36 未実装で `(public)` ルートグループが存在しない | Task 36 の完了を前提条件として明記。未完了なら着手しない |
| 大量企業での `generateStaticParams` ビルド時間増大 | ISR で対応。初回アクセス時にオンデマンド生成、以降はキャッシュ |
| 企業データ変更が公開ページに即時反映されない | `revalidate` 設定（1時間）で許容。即時反映が必要な場合は `revalidatePath` API を追加（将来タスク） |
| 非公開情報の漏洩 | admin client で `select` するカラムを明示的に指定。`contact_info`, `phone_number` 等は除外 |
| ロールバック | ページファイル削除で即時無効化。DB変更は `reviewCount` フィールド追加のみで後方互換 |

## テスト計画

### ユニットテスト

1. **データ取得** (`public.test.ts`)
   - active 企業の正常取得
   - 非 active 企業 → null 返却
   - 不正ID → null 返却
   - メンバー取得（職種・資格フィルタ）
   - レビュー取得（最新順、上限確認）

2. **SEOヘルパー** (`company.test.ts`)
   - メタデータ生成（title, description, OGP 各フィールド）
   - `specialties`/`strengths` null 時のフォールバック description
   - JSON-LD 構造（必須プロパティ、オプショナルプロパティ）
   - レビュー0件 → `aggregateRating`/`review` 省略
   - `strengths` null → `description` 省略、`specialties` null → `knowsAbout` 省略
   - 特殊文字エスケープ（企業名に `"` や `<` が含まれる場合）
   - `NEXT_PUBLIC_BASE_URL` 未設定時のエラー

3. **ページコンポーネント** (`page.test.tsx`)
   - 正常レンダリング（全セクション表示）
   - 404 ケース（存在しない企業、非 active、不正ID）
   - CTA ボタンのリンク先確認
   - JSON-LD script タグの存在確認

### 手動検証

- `curl` でページ取得し、HTML 内のメタタグ・JSON-LD を確認
- Google Rich Results Test 形式でJSON-LDを検証

## 未決事項

1. **Task 36 の共通レイアウト仕様** — ヘッダー・フッター・CTAボタンのコンポーネント名・props が未確定。Task 36 実装後に合わせる。
2. **OGP画像** — 現時点では企業ロゴ（`logo_url`）を使用。動的OGP画像生成は将来タスク。
3. **レビュー表示件数** — 初期は最新20件を表示。ページネーション要否は運用後に判断。
4. **`revalidate` 値** — 初期値1時間。Task 36 の基盤設定と統一する。
