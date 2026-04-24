# Task 36: 公開Webサイト（SEO）基盤実装

## 背景/目的

Requirement 17 に基づき、検索エンジンにインデックスされる公開Webサイトの基盤を構築する。
本登録済み企業・公開中案件の紹介ページを自動生成し、新規ユーザー獲得の導線を作る。

本タスク（Task 36）はその基盤部分：ルーティング設定、ISR構成、共通レイアウト・ヘッダー・フッター（CTAボタン含む）を実装する。
ページの詳細コンテンツ（メタタグ・構造化データ・データ取得）は後続タスク（37〜39）で実装する。

## 非ゴール

- 企業紹介ページの詳細コンテンツ・メタタグ・JSON-LD（Task 37）
- 案件紹介ページの詳細コンテンツ・メタタグ・JSON-LD（Task 38）
- 一覧ページ・sitemap.xml・robots.txt（Task 39）
- OGP画像の動的生成
- 公開ページの検索フィルタリング機能

## 関連する過去plan

- `2026-03-12_phase1-foundation.md` — プロジェクト基盤設計
- `2026-03-13_task17-project-search-browse.md` — 案件検索（既存の認証済みユーザー向け）
- `2026-03-13_task27-responsive-design.md` — レスポンシブ対応方針

## 前提条件・制約

- prefix ID移行済み（`cmp_xxx`, `prj_xxx` 等）
- Next.js App Router（v16.1.6）使用
- 既存ルーティング規約: 動的ルートは `[id]` を統一使用
- 既存の `/projects/[id]` ルートが認証必須で存在 → ルーティング衝突の解決が必要
- `/companies/[id]` は衝突なし（既存は `/company/` 単数形で企業管理用）
- Supabase admin client（service role key）をサーバーサイドデータ取得に使用

## 設計方針

### 採用案: デュアルモードページ + (public) ルートグループ

**企業ページ `/companies/[id]`:**
- `src/app/(public)/companies/[id]/page.tsx` に新規作成
- `(public)` ルートグループ内に配置（URLは `/companies/[id]`）
- 既存ルートとの衝突なし
- `(public)/layout.tsx` で PublicHeader + PublicFooter を共通適用

**案件ページ `/projects/[id]`:**
- 既存の `src/app/projects/[id]/page.tsx` を改修（デュアルモード化）
- 現状: 認証必須 → `redirect('/auth/login')`
- 改修後: 未認証ユーザーには公開SEOビューを表示、認証ユーザーには既存の管理/詳細UIを表示
- PublicPageWrapper コンポーネントで公開表示時にヘッダー・フッター・CTAを付与
- middleware.ts で `/projects/[id]`（詳細ページのみ）を認証不要に変更

**ISR構成:**
- 企業ページ: `revalidate = 3600`（1時間）— 企業情報は更新頻度低
- 案件ページ: `revalidate = 600`（10分）— 案件ステータスは変動しやすい
- `generateStaticParams` はTask 37・38で実装（本タスクでは空配列）

**ミドルウェア変更:**
- `isPublicRoute()` にIDパターン限定で追加（将来の `/companies/*` 管理ルート公開を防止）:
  - `/companies/cmp_[A-Za-z0-9]{22}` → 企業詳細のみ公開
  - `/projects/prj_[A-Za-z0-9]{22}` → 案件詳細のみ公開
- `/projects/new`, `/projects/search`, `/projects` (一覧) は引き続き認証必須
- 末尾スラッシュも許容: `/?$` で終端

**公開ページのデータ取得ルール（セキュリティ）:**
- admin client（service role key）使用時は `select` で公開許可フィールドのみ指定（`select('*')` 禁止）
- 企業: `status === 'active'` のみ。`contact_info` 等の内部フィールドは取得しない
- 案件: `status === 'published'` のみ。`closed` は公開対象外（アーカイブ扱い）
- 公開ビューの必要カラム:
  - 企業: `id, name, address, strengths, specialties, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, referral_badge`
  - 案件: `id, title, description, required_job_categories, required_headcount, location, start_date, end_date, compensation, required_qualifications, required_experience_years, status, company:companies(id, name, address, logo_url, average_rating, identity_verification_status, anti_social_check_status, referral_badge)`

### 見送った案

**案A: ルートグループ再編（既存ルートを (app) に移動）**
- `/projects/` を `(app)/projects/` に移動してURLを維持しつつ分離
- 却下理由: Next.js App Router では2つのルートグループが同一URL `/projects/[id]` を生成するとビルドエラー。根本的に解決にならない

**案B: 公開ページに別URL（`/p/[id]`, `/public/projects/[id]` 等）**
- 却下理由: SEO上、クリーンで予測可能なURLが重要。タスク仕様で `/projects/[id]` が指定されている

**案C: Intercepting Routes / Parallel Routes**
- 却下理由: 過剰に複雑。単純な条件分岐で十分達成可能

## 影響範囲

| ファイル | 変更種別 | 内容 |
|----------|----------|------|
| `src/middleware.ts` | 修正 | 公開ルート追加（IDパターン限定） |
| `src/app/(public)/layout.tsx` | 新規 | 公開ページ共通レイアウト |
| `src/components/public/PublicHeader.tsx` | 新規 | 公開サイトヘッダー |
| `src/components/public/PublicFooter.tsx` | 新規 | 公開サイトフッター |
| `src/components/public/PublicPageWrapper.tsx` | 新規 | 公開ビューラッパー（projects用） |
| `src/app/(public)/companies/[id]/page.tsx` | 新規 | 企業公開ページ（プレースホルダー） |
| `src/app/projects/[id]/page.tsx` | 修正 | デュアルモード化（未認証時は公開ビュー） |

計: 新規5ファイル + 修正2ファイル = 7ファイル

## 実装ステップ

### Step 1: PublicHeader / PublicFooter コンポーネント作成
- `src/components/public/PublicHeader.tsx`
  - ロゴ（「建設円陣」テキストロゴ、ホームリンク）
  - ナビゲーション（企業一覧、案件一覧 — Task 39で実装するがリンクは先に配置）
  - CTAボタン「無料で登録する」→ `/auth/login`
  - レスポンシブ対応（モバイルハンバーガーメニュー）
    - `'use client'` コンポーネント、`useState` で開閉状態管理
    - モバイル時: ハンバーガーアイコンクリックでドロワー表示、メニュー項目+CTAを縦並び
    - デスクトップ時: 横並びナビ + CTAボタン
- `src/components/public/PublicFooter.tsx`
  - サービス名・簡単な説明
  - リンク（利用規約、プライバシーポリシー — プレースホルダー `#`）
  - 「無料で登録する」CTAボタン
  - コピーライト
- `src/components/public/PublicPageWrapper.tsx`
  - PublicHeader + children + PublicFooter をラップ
  - `(public)` ルートグループ外のページ（projects）で使用

**コミットポイント: ✅ 公開UIコンポーネント作成**

### Step 2: (public) ルートグループ + レイアウト作成
- `src/app/(public)/layout.tsx` 作成
  - PublicHeader + PublicFooter を含む共通レイアウト
  - `<main>` タグでコンテンツ領域をラップ
- ルートレイアウト（`src/app/layout.tsx`）は変更不要（既にauth条件付きヘッダー）

**コミットポイント: ✅ 公開ルートグループ作成**

### Step 3: ミドルウェア更新
- `isPublicRoute()` に以下を追加（IDパターン限定で将来の管理ルート露出を防止）:
  ```typescript
  // 企業詳細ページ: /companies/cmp_xxx のみ公開
  if (/^\/companies\/cmp_[A-Za-z0-9]{22}\/?$/.test(pathname)) return true
  // 案件詳細ページ: /projects/prj_xxx のみ公開
  if (/^\/projects\/prj_[A-Za-z0-9]{22}\/?$/.test(pathname)) return true
  ```
- PROTECTED_ROUTES の `/projects` は維持（一覧・新規作成は認証必須のまま）
- 不正IDパターン（`/projects/invalid`）は isPublicRoute に一致せず → PROTECTED_ROUTES で認証チェック → 未認証なら middleware がリダイレクト → **SEO対策**: ページ側で `notFound()` を呼ぶことで、有効なIDパターンだがDB上存在しないケースは 404 を返す

**コミットポイント: ✅ ミドルウェア更新**

### Step 4: 企業公開ページ（プレースホルダー）作成
- `src/app/(public)/companies/[id]/page.tsx`
  - ISR設定: `export const revalidate = 3600`
  - `generateMetadata` — 基本的なtitle/descriptionのみ（詳細はTask 37）
  - ページ内容: 企業名と「詳細はTask 37で実装予定」プレースホルダー
  - `notFound()` for:
    - 無効なID形式（`isValidPrefixedId(id, 'cmp')` でチェック）
    - DB上に存在しない企業
    - `status !== 'active'` の企業
  - Supabase admin client でデータ取得（**`select` は公開許可フィールドのみ指定**）:
    ```typescript
    .select('id, name, address, strengths, specialties, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, referral_badge')
    .eq('id', id)
    .eq('status', 'active')
    .single()
    ```

**コミットポイント: ✅ 企業公開ページプレースホルダー**

### Step 5: 案件公開ページ（デュアルモード化）
- `src/app/projects/[id]/page.tsx` を改修
  - **具体的な変更箇所:**
    1. `getCurrentUser()` の結果による分岐を変更:
       - Before: `if (!user || !user.phone_verified) { redirect('/auth/login') }`
       - After: `const user = await getCurrentUser()` の結果を保持し、null/未認証時はリダイレクトせず公開ビューへ分岐
    2. 未認証時の表示:
       - `status === 'published'` の案件のみ表示（`closed` は含めない）
       - `PublicPageWrapper` でラップ（ヘッダー・フッター・CTA付与）
       - `ApplyButton` を非表示（未認証ユーザーには不要）
       - `ReviewPrompt` を非表示
       - 戻るリンクは非表示（公開一覧ページがまだ無いため。Task 39で `/projects` 公開一覧実装後にリンク追加）
       - 代わりに「アプリで詳細を見る」「無料で登録する」CTAボタンを表示
    3. 認証時: 既存の動作を完全維持（`redirect`, `ApplyButton`, `ReviewPrompt` 含む）
  - ISR設定: `export const revalidate = 600`
  - `generateMetadata` — 基本的なtitle/descriptionのみ（詳細はTask 38）
  - データ取得: 未認証時は `select` で公開許可フィールドのみ指定

**コミットポイント: ✅ 案件ページデュアルモード化**

### Step 6: テスト・動作確認
- ミドルウェアのルーティングテスト:
  - 未認証で `/companies/cmp_[valid22chars]` にアクセス → 200（公開）
  - 未認証で `/projects/prj_[valid22chars]` にアクセス → 200（公開）
  - 未認証で `/companies/` (一覧URL) → isPublicRouteに一致しない
  - 未認証で `/projects/new`, `/projects/search` → 認証リダイレクト（保護維持）
  - 未認証で `/projects/invalid_id` → isPublicRouteに一致しない（PROTECTED_ROUTESで保護）
  - 末尾スラッシュ付き `/companies/cmp_xxx/` → 200（公開）
  - 不正ID形式で公開ページにアクセス → `notFound()` で 404
  - DB上に存在しないIDで公開ページにアクセス → `notFound()` で 404
  - `status !== 'active'` の企業ページ → `notFound()` で 404
  - `status !== 'published'` の案件ページ（未認証時）→ `notFound()` で 404
- 認証済みユーザーの既存動作:
  - 認証済みで `/projects/[id]` → 既存の管理/詳細UI表示（変更なし）
- PublicHeader / PublicFooter が正しく表示されること
- ISR revalidate が設定されていること
- lint / type-check 通過

**コミットポイント: ✅ テスト通過**

## リスクとロールバック

| リスク | 影響 | 対策 |
|--------|------|------|
| ミドルウェア変更で既存ルートが壊れる | 認証バイパスの脆弱性 | IDパターン限定の正規表現（`/companies/cmp_[A-Za-z0-9]{22}/?$`）で厳密マッチ。将来の管理ルート（`/companies/settings` 等）は一致しない |
| ISR設定がビルドに影響 | ビルドエラー | revalidateは静的エクスポートに影響しない。generateStaticParamsは空配列で安全 |
| 公開ページからの内部データ漏洩 | `contact_info`等の非公開情報露出 | `select('*')` 禁止。公開許可フィールドのみ明示的に `select` 指定。admin client使用でもコード側でフィルタ徹底 |
| ルートレイアウト変更なし | 公開ページにappヘッダーが残る | ルートレイアウトは既に認証条件付きヘッダー。未認証時はapp headerは表示されない |
| ISRキャッシュにプライベートデータ混入 | ビルド時にキャッシュされた公開ページに内部データ | 公開ページのクエリは公開フィールドのみ。statusフィルタ必須で非公開企業/案件のキャッシュを防止 |

**ロールバック:** git revert で全変更を戻せる。DBスキーマ変更なし。

## テスト計画

- **ユニットテスト**: PublicHeader / PublicFooter のレンダリングテスト（vitest + testing-library）
- **ルーティングテスト**: ミドルウェアの公開ルート判定ロジック（vitest）
  - 正常IDパターン、不正IDパターン、末尾スラッシュ有無、クエリパラメータ付きを網羅
- **統合テスト**: 未認証アクセスで公開ページが200を返すこと
- **404テスト**: 不正ID、存在しないID、非公開ステータスで404が返ること
- **回帰テスト**: 既存の認証必須ルートが引き続き保護されていること
- **lint / type-check**: 全通過

## codex-delegate レビュー結果（2026-03-14）

**Verdict: NEEDS WORK → 修正済み**

指摘と対応:
1. ✅ 公開ページのDBカラム最小化・公開条件の明記 → 設計方針に「公開ページのデータ取得ルール」セクション追加、Step 4/5にselectフィールド明記
2. ✅ PublicProjectDetailの戻るリンク/ApplyButton/ReviewPromptの公開コンテキスト対応 → Step 5に未認証時の非表示ルール明記
3. ✅ middlewareの公開判定をIDパターン限定に → `/companies/cmp_` パターン限定に変更
4. ✅ Step 5のgetCurrentUser分岐の具体的変更箇所 → Before/After形式で明記
5. ✅ 正規表現の末尾スラッシュ対応 → `/?$` パターン追加
6. ✅ ハンバーガーメニューの状態管理仕様 → Step 1に最小仕様追記
7. ✅ 不正IDアクセス時のSEO対応（404 vs リダイレクト）→ Step 3/6にエッジケース記載
8. ✅ closed案件の公開可否 → `published` のみに決定、Step 5に明記
9. ✅ ISRキャッシュへのプライベートデータ混入リスク → リスク表に追加

## 未決事項

- 公開ヘッダーのナビゲーション項目の最終確定（企業一覧・案件一覧ページはTask 39で実装）
- OGP画像生成の方式（Task 37-38で決定）
- 公開ページのGA4トラッキング設定（Phase 4で対応予定）
