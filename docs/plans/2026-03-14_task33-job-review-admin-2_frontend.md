# Task 33-2: 求人審査機能 — Frontend UI

**日付:** 2026-03-14
**タグ:** admin, job-posting, review, ui, frontend
**ステータス:** Draft
**親タスク:** [2026-03-14_job-review-admin.md](./2026-03-14_job-review-admin.md)
**依存:** Task 33-1（Backend API）

---

## 背景 / 目的

Task 33（求人審査機能）のフロントエンド部分。管理画面の求人一覧画面・詳細画面・審査アクション UI を実装する。Task 26（案件審査）の UI パターンを踏襲する。

## 非ゴール

- Backend API（Task 33-1 — 本サブタスクの前提）
- 求人掲載依頼の企業側 UI（Task 32 — 実装済み）

## 前提条件・依存

- Task 33-1（Backend API）が実装済みであること
- Task 24（管理画面基盤）実装済み: レイアウト・サイドバー
- サイドバーに `/admin/job-postings` リンク設定済み
- パターン参照: `src/app/admin/projects/` 配下の実装
- パターン参照: `src/components/admin/projects/` 配下のコンポーネント

---

## 実装ステップ

### Step 1: 求人一覧画面 + テーブルコンポーネント + ステータスバッジ

**ファイル**:
- `src/app/admin/job-postings/page.tsx`
- `src/components/admin/job-postings/JobPostingsTable.tsx`
- `src/components/admin/job-postings/JobPostingStatusBadge.tsx`

**一覧画面（`/admin/job-postings`）:**
- Client Component でテーブル表示
- **ステータスタブ**: 「審査中」（デフォルト）/「公開中」/「差し戻し」/「掲載終了」/「全て」
  - タブクリック → `fetch('/api/admin/job-postings?status=<tab>')` で再取得
  - 各タブに件数バッジ表示（`counts` レスポンスを使用）
  - タブ切り替え時にカーソルをリセット
- **検索**: テキスト入力欄 + 検索ボタン
  - 300ms デバウンスで自動検索
- **テーブル列**: 求人タイトル / 投稿企業名 / 勤務地 / 雇用形態 / 給与 / ステータス / 投稿日時
  - 求人タイトルクリックで `/admin/job-postings/[id]` へ遷移
- **ページネーション**: 「さらに読み込む」ボタン（`nextCursor` が null なら非表示）
- **エラー表示**: fetch 失敗時にインラインエラーメッセージ
- **空状態**: 「該当する求人はありません」

**ステータスバッジ:**
- under_review: 黄色
- published: 緑
- rejected: 赤
- closed: グレー
- draft: 青

**パターン参照**: `src/app/admin/projects/page.tsx`（ほぼ同一構造）

**コミット可能ポイント**: Step 1 完了後

### Step 2: 求人詳細・審査画面 + 審査アクション + 差し戻しモーダル

**ファイル**:
- `src/app/admin/job-postings/[id]/page.tsx`
- `src/components/admin/job-postings/JobPostingReviewActions.tsx`
- `src/components/admin/job-postings/JobPostingRejectModal.tsx`

**詳細画面（`/admin/job-postings/[id]`）:**
- Client Component で求人詳細 + 企業情報を表示
- パンくずナビ: 求人管理 > 求人詳細
- セクション分け:
  - 基本情報: タイトル、仕事内容、勤務地、給与、雇用形態
  - 勤務条件: 勤務時間、休日、契約期間、試用期間
  - 待遇: 福利厚生、加入保険、受動喫煙防止措置
  - 応募要件: 応募条件、募集人数、学歴条件
  - 補足: 事業内容、職場情報・PR
  - 画像表示（image_urls）
  - メタ情報: 管理番号、ステータスバッジ、差し戻し理由（rejected の場合）
  - 投稿企業情報
  - 日時: 投稿日時、更新日時、公開日時

**審査アクション（`JobPostingReviewActions`）:**
- `under_review` の場合:
  - 「承認する」ボタン → `window.confirm()` 確認 → POST /approve
  - 「差し戻す」ボタン → `JobPostingRejectModal` を開く
- `published` の場合:
  - 「掲載終了する」ボタン → `window.confirm()` 確認 → POST /close
- 処理中のローディング表示
- 成功時: `router.refresh()` + インラインの成功メッセージ（useState でバナー表示、`src/app/admin/projects/[id]/page.tsx` の既存パターンに合わせる）
- エラー時: インラインエラーメッセージ表示
  - `409 Conflict`: 「ステータスが変更されています。再読み込みしてください。」+ 再読み込みボタン
  - その他: API レスポンスの `error` メッセージを表示

**差し戻しモーダル（`JobPostingRejectModal`）:**
- テキストエリア（理由入力、必須、1〜1000文字）
- 文字数カウンタ（マルチバイト対応: `[...value].length`）
- 「差し戻す」ボタン → POST /reject
- 「キャンセル」ボタン

**パターン参照**: `src/app/admin/projects/[id]/page.tsx`

### Step 3: 最終検証

```bash
npm run lint         # lint エラーなし
npm run type-check   # 型エラーなし
npm test             # 全テスト通過
npm run build        # ビルド成功
```

- サイドバーの「求人管理」リンクが正しく動作すること確認
- ダッシュボードの「審査中求人」件数からの遷移確認

**コミット可能ポイント**: `feat(task33-2): add admin job posting review UI`

---

## 実装 PR

_（実装後に記載）_
