# Task 32-1: 求人掲載依頼 — API・バックエンド実装

**親Plan**: docs/plans/2026-03-14_job-posting.md

## 背景/目的

求人掲載依頼機能のバックエンド層を実装する。CRUD API、バリデーション、ヘルパー関数、referenceNumber自動採番、ステータス遷移API、ユニットテストを含む。

## 非ゴール

- フロントエンドUI（Sub-task 32-2）
- 画像アップロードAPI（Sub-task 32-2で実装）
- 運営審査API（Task 33）
- XMLフィード生成（Task 34/35）

## 前提条件・制約

- `job_postings` テーブル・型定義は既存
- Projects API（`src/app/api/projects/`）のパターンを踏襲
- 動的ルートは `[id]` を使用
- バリデーションは手動（Zodなし）、`{ error: string }` 返却パターン
- レスポンスは snake_case → camelCase 変換
- 認可: `getCurrentUser()` で認証、`company_id` 一致で所有権チェック
- prefix ID: `jpst_`、`isValidPrefixedId(id, 'jpst')` でバリデーション

## 設計方針

### API エンドポイント一覧

| Method | Path | 説明 |
|--------|------|------|
| POST | `/api/job-postings` | 求人作成（draft or under_review） |
| GET | `/api/job-postings` | 自社求人一覧取得 |
| GET | `/api/job-postings/[id]` | 求人詳細取得 |
| PATCH | `/api/job-postings/[id]` | 求人更新 |
| DELETE | `/api/job-postings/[id]` | 求人削除（draftのみ） |
| POST | `/api/job-postings/[id]/submit` | 審査提出（draft → under_review） |
| POST | `/api/job-postings/[id]/close` | 掲載終了（published → closed） |

### バリデーション方針

- **下書き保存時**: `title` のみ必須。他フィールドは提供された場合のみバリデーション
- **審査提出時**: 全必須フィールドをバリデーション（title, description, state, city, salary, jobType, benefits, insurance, preventSmoke, workingHours, holiday, contractPeriod）
- **文字列長制限**: title 200文字、description 5000文字、その他テキスト 1000文字
- **jobType**: `full_time | contract | dispatch | part_time | freelance` の enum チェック
- **salary**: Req 16-2 に基づき自由テキスト（「年収/月給/時給/日給+金額+円」等の説明をプレースホルダーで促すが、フォーマット強制はしない。XMLフィード生成時にフォーマット変換を行う — Task 34/35）
- **headcount**: 正の整数（任意）
- **imageUrls**: 最大6枚
- **企業ステータスチェック**: 本登録（active）企業のみ求人作成・提出可能。仮登録企業はブロック

### referenceNumber 生成

```
JP-YYYYMMDD-XXXXX（例: JP-20260314-00001）
```

- 作成日の `YYYYMMDD`（**JST固定**: `Asia/Tokyo`）+ 日別連番5桁
- 実装: 同日プレフィックス `JP-YYYYMMDD-` で LIKE 検索し既存最大番号を取得、+1
- DB UNIQUE制約（既存migration `20260312000011` で定義済み）で競合防止
- 競合時は最大3回リトライ。上限超過時は500エラー（運用対応: 手動再実行）

### ステータス遷移

```
draft → under_review（submit）
under_review → published（admin承認 = Task 33）
under_review → rejected（admin差し戻し = Task 33）
published → closed（企業側 or 運営側）
rejected → draft（企業がPATCHで編集保存した時点で即リセット。rejection_reasonもクリア）
```

## 実装ステップ

### Step 1: lib層（定数・ヘルパー・referenceNumber生成）
- `src/lib/job-postings/constants.ts` — 定数定義（MAX_IMAGES=6、JOB_TYPES等）
- `src/lib/job-postings/helpers.ts` — Row→Response変換関数
- `src/lib/job-postings/reference-number.ts` — referenceNumber生成関数
- **コミットポイント**

### Step 2: バリデーション
- `src/lib/job-postings/validation.ts` — 作成・更新・提出バリデーション
- draft/submitモード切替
- **コミットポイント**

### Step 3: CRUD API（作成・一覧・詳細・更新・削除）
- `src/app/api/job-postings/route.ts` — POST（作成）, GET（自社一覧）
- `src/app/api/job-postings/[id]/route.ts` — GET（詳細）, PATCH（更新）, DELETE（削除）
- 作成時に referenceNumber 自動採番
- 作成・更新時に企業ステータス（active）チェック
- 更新時に rejected → draft 即リセット（rejection_reason クリア）
- 削除は draft のみ許可
- **コミットポイント**

### Step 4: ステータス遷移API + 運営通知
- `src/app/api/job-postings/[id]/submit/route.ts` — draft → under_review
- `src/app/api/job-postings/[id]/close/route.ts` — published → closed
- optimistic locking パターン
- submit時に運営への通知を作成（Req 16-4: 既存の `createNotificationsForCompany` パターン踏襲、admin向け通知）
- **コミットポイント**

### Step 5: ユニットテスト
- `src/__tests__/unit/job-postings/validation.test.ts` — バリデーション関数テスト
- `src/__tests__/unit/job-postings/reference-number.test.ts` — referenceNumber生成テスト
- `src/__tests__/unit/job-postings/helpers.test.ts` — ヘルパー関数テスト
- **コミットポイント**

### Step 6: セルフレビュー・lint・型チェック
- `npm run lint` / `npm run type-check` 通過確認
- diff 読み通し
- **コミットポイント（修正がある場合）**

## リスクとロールバック

- **referenceNumber 競合**: UNIQUE制約 + 最大3回リトライ。万一失敗時は500エラー返却
- **ロールバック**: `git revert` で個別に戻せる

## テスト計画

- バリデーション: 正常系・異常系（各フィールド）、draftモード・submitモード
- バリデーション: 企業ステータスチェック（仮登録企業のブロック確認）
- referenceNumber: フォーマット検証、JST日付の正確性
- submit: 運営通知が作成されることの確認
- ヘルパー: snake_case → camelCase 変換の正確性
