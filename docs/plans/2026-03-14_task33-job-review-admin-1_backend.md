# Task 33-1: 求人審査機能 — Backend API + テスト

**日付:** 2026-03-14
**タグ:** admin, job-posting, review, api, backend
**ステータス:** Draft
**親タスク:** [2026-03-14_job-review-admin.md](./2026-03-14_job-review-admin.md)

---

## 背景 / 目的

Task 33（求人審査機能）のバックエンド部分。管理者向け求人審査 API（一覧・詳細・承認・差し戻し・掲載終了）と統合テストを実装する。Task 26（案件審査）の API パターンを踏襲する。

## 非ゴール

- フロントエンド UI（Task 33-2）
- 求人 CRUD API（Task 32 — 実装済み）
- DB マイグレーション（既存テーブルで対応可能）

## 前提条件・依存

- Task 32（求人掲載依頼）実装済み
- Task 24（管理画面基盤）実装済み: `getCurrentAdmin()`, `createAdminClient()`
- Task 22（通知サービス）実装済み: `createNotificationsForCompany()`
- 通知テンプレート定義済み: `job_posting_approved`, `job_posting_rejected`
- prefix ID: `jpst_`（`isValidPrefixedId(id, 'jpst')`）
- パターン参照: `src/app/api/admin/projects/` 配下の実装

---

## 実装ステップ

### Step 1: 管理者求人ヘルパー関数

**ファイル**: `src/lib/admin/job-postings/helpers.ts`

- `adminJobPostingListItemToResponse(row)` — 一覧用の snake→camel 変換（企業名含む）
- `adminJobPostingDetailToResponse(row, company)` — 詳細用の変換（企業情報含む）
- 型定義: `AdminJobPostingListItem`, `AdminJobPostingDetail`
- パターン参照: `src/lib/admin/projects/helpers.ts`

**検証**: 型チェック通過

**コミット可能ポイント**: Step 1 完了後

### Step 2: GET /api/admin/job-postings（一覧取得）

**ファイル**: `src/app/api/admin/job-postings/route.ts`

- `getCurrentAdmin()` で管理者認証
- クエリパラメータ: `status`, `query`, `cursor`, `limit`（親 Plan の設計方針参照）
- `job_postings` テーブル SELECT + `companies` JOIN
- `draft` は管理者一覧から除外（`status != 'draft'` を常に適用、`all` の場合も含む）
- ソート: under_review は ASC（FIFO）、それ以外は DESC
- カーソルページネーション
- 件数集計（`GROUP BY status`、draft 除外）
- レスポンス: `{ jobPostings, counts, nextCursor }`
- パターン参照: `src/app/api/admin/projects/route.ts`

### Step 3: GET /api/admin/job-postings/[id]（詳細取得）+ POST .../approve（承認）

**ファイル**:
- `src/app/api/admin/job-postings/[id]/route.ts`
- `src/app/api/admin/job-postings/[id]/approve/route.ts`

**詳細取得:**
- `getCurrentAdmin()` + `isValidPrefixedId(id, 'jpst')`
- 全フィールド取得 + 企業情報 JOIN
- 全ステータス閲覧可（管理者権限）

**承認:**
- ステータス確認: `under_review` のみ
- DB UPDATE: `status='published'`, `published_at=NOW()`, `rejection_reason=null`
- 楽観的ロック: `eq('status', 'under_review')` → 更新件数 0 なら `409 Conflict`（「ステータスが変更されています。再読み込みしてください。」）
- 通知: `createNotificationsForCompany()` で `job_posting_approved`
- ログ: `[ADMIN_ACTION] admin_id=... action=approve job_posting_id=... timestamp=...`

### Step 4: POST .../reject（差し戻し）+ POST .../close（掲載終了）

**ファイル**:
- `src/app/api/admin/job-postings/[id]/reject/route.ts`
- `src/app/api/admin/job-postings/[id]/close/route.ts`

**差し戻し:**
- reason バリデーション: `trim()` 後に判定。空白のみは 400（`reason is required`）。`[...reason.trim()].length` で 1〜1000文字（マルチバイト対応）
- DB UPDATE: `status='rejected'`, `rejection_reason=reason.trim()`
- 楽観的ロック: `eq('status', 'under_review')` → 更新件数 0 なら `409 Conflict`
- 通知: `job_posting_rejected`

**掲載終了:**
- ステータス確認: `published` のみ
- DB UPDATE: `status='closed'`
- 楽観的ロック: `eq('status', 'published')` → 更新件数 0 なら `409 Conflict`
- 通知なし（Req に要件なし）

**コミット可能ポイント**: Step 2–4 完了後 `feat(task33-1): add admin job posting review APIs`

### Step 5: 統合テスト

**ファイル**:
- `src/__tests__/integration/admin/job-postings/review.test.ts`
- `src/__tests__/integration/admin/job-postings/list.test.ts`

**承認 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 承認: 正常系 | under_review → published、published_at 設定、通知作成確認 |
| 承認: 管理者未認証 | 401 Unauthorized |
| 承認: 求人なし | 404 Not Found |
| 承認: ID 不正 | 404 Not Found |
| 承認: published 求人 | 400 |
| 承認: rejected 求人 | 400 |
| 承認: draft 求人 | 400 |
| 承認: closed 求人 | 400 |
| 承認: 楽観的ロック競合 | 409 Conflict（別管理者が先に更新） |

**差し戻し API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 差し戻し: 正常系 | under_review → rejected + rejection_reason 保存 + 通知作成 |
| 差し戻し: 管理者未認証 | 401 |
| 差し戻し: 理由なし | 400 |
| 差し戻し: 理由が空文字 | 400 |
| 差し戻し: 理由が空白のみ | 400（trim 後に空） |
| 差し戻し: 理由が1001文字以上 | 400 |
| 差し戻し: published 求人 | 400 |
| 差し戻し: マルチバイト文字1000文字 | 200 OK |
| 差し戻し: 楽観的ロック競合 | 409 Conflict |

**掲載終了 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 掲載終了: 正常系 | published → closed |
| 掲載終了: 管理者未認証 | 401 |
| 掲載終了: under_review 求人 | 400 |
| 掲載終了: rejected 求人 | 400 |
| 掲載終了: draft 求人 | 400 |
| 掲載終了: 既に closed | 400 |
| 掲載終了: 楽観的ロック競合 | 409 Conflict |

**一覧取得 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 一覧: デフォルト（under_review） | under_review 求人のみ返却 |
| 一覧: status=published | published 求人のみ返却 |
| 一覧: status=all | draft 除く全求人返却 |
| 一覧: ページネーション | cursor/limit による分割取得 |
| 一覧: 管理者未認証 | 401 |
| 一覧: 企業名の取得 | companyName が正しく返却 |
| 一覧: query 検索（タイトル） | 求人タイトル部分一致で絞り込み |
| 一覧: query 検索（企業名） | 企業名部分一致で絞り込み |
| 一覧: counts 返却 | 各ステータスの件数が正しく返却（draft 除外） |
| 一覧: counts に draft が含まれない | draft 求人が counts に含まれないことを検証 |
| 一覧: 無効な status 値 | デフォルト（under_review）にフォールバック |
| 一覧: 不正な cursor 値 | カーソルなし（先頭から）にフォールバック |
| 一覧: 不正な limit 値 | デフォルト（20）にフォールバック |

**詳細取得 API テスト:**

| テスト | 検証内容 |
|--------|---------|
| 詳細: 正常系 | 全フィールド + 企業情報が返却 |
| 詳細: 全ステータス閲覧可 | draft 含め管理者は全ステータス閲覧可 |
| 詳細: 管理者未認証 | 401 |
| 詳細: 存在しない ID | 404 |

**検証**: 全テスト通過

**コミット可能ポイント**: `test(task33-1): add admin job posting review integration tests`

### Step 6: 最終検証

```bash
npm run lint         # lint エラーなし
npm run type-check   # 型エラーなし
npm test             # 全テスト通過
```

---

## 実装 PR

_（実装後に記載）_
