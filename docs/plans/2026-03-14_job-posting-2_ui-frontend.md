# Task 32-2: 求人掲載依頼 — UI・フロントエンド実装

**親Plan**: docs/plans/2026-03-14_job-posting.md

## 背景/目的

求人掲載依頼機能のフロントエンド層を実装する。求人掲載依頼フォーム（全入力項目）、自社求人一覧管理画面、求人詳細画面、画像アップロードUIを含む。

## 非ゴール

- バックエンドAPI（Sub-task 32-1 で実装済み前提）
- 運営審査UI（Task 33）
- 公開求人一覧・検索ページ（公開サイト側）

## 前提条件・依存

- **依存**: Sub-task 32-1（API・バックエンド）が完了していること
- 既存UIパターンを踏襲（Projects管理画面: `src/app/projects/`, `src/components/projects/`）
- 企業管理画面のナビゲーションに求人リンク追加
- 画像アップロードは企業写真アップロード（`src/app/api/companies/[id]/photos/`）のパターンを踏襲

## 設計方針

### ページ構成

| Path | 説明 | 種別 |
|------|------|------|
| `/job-postings` | 自社求人一覧 | Server Component → Client List |
| `/job-postings/new` | 求人新規作成 | Server Component → Client Form |
| `/job-postings/[id]` | 求人詳細・編集 | Server Component → Client Form |

### コンポーネント構成

- `JobPostingList` — 自社求人一覧表示（ステータスタブ、ステータスバッジ）
- `JobPostingForm` — 求人作成・編集フォーム（全入力項目、下書き保存・審査提出ボタン）
- `JobPostingImageUpload` — 画像アップロード（最大6枚、プレビュー、削除）

### フォーム入力項目

**必須項目:**
- 募集職種（title）: テキスト入力
- 仕事内容（description）: テキストエリア
- 勤務地 — 都道府県（state）: セレクトボックス、市区町村以下（city）: テキスト入力
- 給与（salary）: テキスト入力（例: 「月給 250,000円〜350,000円」）
- 雇用形態（jobType）: セレクトボックス（正社員/契約社員/派遣社員/パート/アルバイト/業務委託）
- 福利厚生（benefits）: テキストエリア
- 加入保険（insurance）: テキスト入力
- 受動喫煙防止措置（preventSmoke）: テキスト入力
- 勤務時間（workingHours）: テキスト入力
- 休日（holiday）: テキスト入力
- 契約期間（contractPeriod）: テキスト入力

**任意項目:**
- 最寄り駅（station）: テキスト入力
- 応募条件（requirements）: テキストエリア
- 募集人数（headcount）: 数値入力
- 学歴（education）: テキスト入力
- 試用期間（trialPeriod）: テキスト入力
- 事業内容（businessContents）: テキストエリア
- 職場情報・PR（jobInformation）: テキストエリア
- 企業写真（imageUrls）: 画像アップロード（最大6枚）

### ステータス表示

| ステータス | バッジ色 | ラベル |
|-----------|---------|--------|
| draft | gray | 下書き |
| under_review | yellow | 審査中 |
| published | green | 公開中 |
| rejected | red | 差し戻し |
| closed | gray | 掲載終了 |

### 画像アップロードAPI

| Method | Path | 説明 |
|--------|------|------|
| POST | `/api/job-postings/[id]/photos` | 画像追加（FormData） |
| DELETE | `/api/job-postings/[id]/photos` | 画像削除（body: { url }) |

## 実装ステップ

### Step 1: 画像アップロードAPI + DBマイグレーション
- `supabase/migrations/YYYYMMDDHHMMSS_create_job_posting_image_rpcs.sql` — RPC関数追加
  - `append_job_posting_image(p_id TEXT, p_url TEXT)` — 行ロック + 枚数チェック（MAX 6）+ image_urls 配列追加
  - `remove_job_posting_image(p_id TEXT, p_url TEXT)` — image_urls 配列から削除
- `src/app/api/job-postings/[id]/photos/route.ts` — POST（追加）, DELETE（削除）
- 画像制約バリデーション: MIME type（JPG/PNG）、ファイルサイズ（8MB以下）
- 企業写真アップロードパターンを踏襲（RPC + ロールバック）
- **コミットポイント**

### Step 2: 求人一覧ページ
- `src/app/job-postings/page.tsx` — Server Component（認証チェック → データ取得）
- `src/components/job-postings/JobPostingList.tsx` — Client Component（一覧表示・ステータスフィルタ）
- ステータスタブ、ステータスバッジ、新規作成ボタン
- **コミットポイント**

### Step 3: 求人作成・編集フォーム
- `src/app/job-postings/new/page.tsx` — 新規作成ページ
- `src/app/job-postings/[id]/page.tsx` — 詳細・編集ページ
- `src/components/job-postings/JobPostingForm.tsx` — フォームコンポーネント（全入力項目）
- 下書き保存・審査提出ボタン、差し戻し理由表示
- **コミットポイント**

### Step 4: 画像アップロードUI・ナビゲーション追加
- `src/components/job-postings/JobPostingImageUpload.tsx` — 画像アップロードコンポーネント
- 企業管理画面のナビゲーションに「求人管理」リンク追加
- **コミットポイント**

### Step 5: セルフレビュー・lint・型チェック・動作確認
- `npm run lint` / `npm run type-check` 通過確認
- diff 読み通し
- サーバー起動して画面表示確認
- **コミットポイント（修正がある場合）**

## リスクとロールバック

- **画像アップロード失敗**: 既存パターン（RPC + Storage ロールバック）で対処
- **フォーム入力項目の多さ**: セクション分割UIで視認性を確保
- **ロールバック**: `git revert` で個別に戻せる

## テスト計画

- フォーム表示・入力のスモークテスト
- 画像アップロード・削除の動作確認（MIME type / サイズ制限の拒否テスト含む）
- ステータスバッジの表示確認
- レスポンシブ表示の確認

## 実装結果

### 完了日: 2026-03-14

### 作成ファイル
- `supabase/migrations/20260314200000_job_posting_image_rpcs.sql` — RPC関数
- `src/app/api/job-postings/[id]/photos/route.ts` — 画像アップロードAPI
- `src/app/job-postings/layout.tsx` — レイアウト
- `src/app/job-postings/page.tsx` — 求人一覧
- `src/app/job-postings/new/page.tsx` — 新規作成
- `src/app/job-postings/[id]/page.tsx` — 詳細
- `src/components/job-postings/JobPostingStatusBadge.tsx`
- `src/components/job-postings/JobPostingCard.tsx`
- `src/components/job-postings/JobPostingList.tsx`
- `src/components/job-postings/JobPostingForm.tsx`
- `src/components/job-postings/JobPostingDetail.tsx`
- `src/components/job-postings/JobPostingImageUpload.tsx`

### 変更ファイル
- `src/components/company/CompanyProfile.tsx` — 求人管理リンク追加
- `src/types/database.ts` — RPC型定義追加

### テスト (35 tests, all pass)
- `JobPostingStatusBadge.test.tsx` (6 tests)
- `JobPostingList.test.tsx` (6 tests)
- `JobPostingForm.test.tsx` (7 tests)
- `JobPostingImageUpload.test.tsx` (7 tests)
- `photos-api.test.ts` (9 tests)

### コードレビュー結果
- Critical: 管理詳細ページのアクセス制御修正（他社の公開求人閲覧を禁止）
- Warning: 401/403エラー時のログインリダイレクト追加
- Warning: 絵文字使用を除去
- 詳細: `docs/reviews/2026-03-14_task32-2_job-posting-frontend.md`
