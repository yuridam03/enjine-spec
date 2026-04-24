# Task 45-8-2: 管理画面ブランド適用 — 一覧ページ + 詳細ページ

**日付**: 2026-03-16
**親Plan**: [docs/plans/2026-03-16_task45-8_admin-ui.md](./2026-03-16_task45-8_admin-ui.md)
**タグ**: admin, ui, brand, list, detail, companies, projects, job-postings, antisocial-checks
**ステータス**: 未着手

---

## 背景 / 目的

Task 45-8 の第2サブタスク。管理画面の一覧ページ（4ページ）と詳細ページ（3ページ）に
ブランドデザインを統一的に適用する。

サブタスク1（AdminHeader/Sidebar/ダッシュボード/ログイン）が完了した状態で実施する。
共有コンポーネントのブランドベースラインが確立済みのため、
各ページ固有の要素に対してパターンを適用する。

## 前提条件

- サブタスク1（45-8-1）が完了済み
- AdminHeader / AdminSidebar のブランド適用済み
- ブランドトークン・フォント設定済み

## 依存関係

- Task 45-8-1（共有コンポーネント + ダッシュボード + ログイン）完了後に実施

---

## 対象ファイル（7ファイル）

### 一覧ページ（4ファイル）

| ファイル | 行数 | 現在のbrand使用数 | 変更規模 |
|---------|------|------------------|---------|
| `src/app/admin/companies/page.tsx` | 145 | 3 | 小 |
| `src/app/admin/projects/page.tsx` | 235 | 6 | 小 |
| `src/app/admin/job-postings/page.tsx` | 256 | 6 | 小 |
| `src/app/admin/antisocial-checks/page.tsx` | 315 | 4 | 小 |

### 詳細ページ（3ファイル）

| ファイル | 行数 | 現在のbrand使用数 | 変更規模 |
|---------|------|------------------|---------|
| `src/app/admin/companies/[id]/page.tsx` | 328 | 1 | 中 |
| `src/app/admin/projects/[id]/page.tsx` | 308 | 2 | 中 |
| `src/app/admin/job-postings/[id]/page.tsx` | 424 | 2 | 中 |

---

## 実装ステップ

### Step 1: 一覧ページ — 企業管理

**ファイル**: `src/app/admin/companies/page.tsx`

変更内容:
- ページ見出し: `font-serif` が適用されていることを確認
- テーブルリンクのホバー: `text-brand-primary hover:text-brand-primary` → `hover:underline`（ホバー時に色変化を付与）
- ステータスバッジ: セマンティック色（amber=仮登録、green=本登録、red=停止）は維持
- 検索入力: focus ring がブランドカラーであることを確認
- 空状態テキスト: `text-stone-500` 維持

### Step 2: 一覧ページ — 案件管理・求人管理・反社チェック

**ファイル**:
- `src/app/admin/projects/page.tsx`
- `src/app/admin/job-postings/page.tsx`
- `src/app/admin/antisocial-checks/page.tsx`

変更内容（3ファイル共通パターン）:
- ページ見出し: `font-serif` 確認
- タブ active 状態: `border-brand-primary text-brand-primary` 確認
- タブ badge（active時）: `bg-brand-primary-light text-brand-primary` 確認
- テーブルリンクのホバー: `hover:underline` に統一
- 「さらに読み込む」ボタン: `border-stone-300 hover:bg-stone-50` 維持（控えめボタンとして適切）
- ステータスバッジ: 既存のセマンティック色を維持、`draft`/`under_review` バッジが `bg-brand-primary-light text-brand-primary` であることを確認

### Step 3: 詳細ページ — 企業情報審査

**ファイル**: `src/app/admin/companies/[id]/page.tsx`

変更内容:
- 戻るリンク（「← 企業一覧に戻る」）: `text-stone-600 hover:text-stone-900` → `text-stone-600 hover:text-brand-primary`
- ページ見出し（企業名）: `font-serif` 追加
- セクション見出し（「基本情報」「企業概要」等）: `font-serif text-lg font-semibold` に統一
- 情報ラベル: `text-stone-500` 維持（読みやすさ優先）
- ステータスバッジ: セマンティック色維持
- アクションボタン: セマンティック色維持（承認=green、差し戻し=amber、停止=red）
- モーダルオーバーレイ: `bg-brand-primary/50` 確認（既に適用済みの場合が多い）
- モーダル内テキストエリア focus: `focus:ring-brand-primary` 確認

### Step 4: 詳細ページ — 案件審査

**ファイル**: `src/app/admin/projects/[id]/page.tsx`

変更内容:
- 戻るリンク: `hover:text-brand-primary` に統一
- ページ見出し（案件名）: `font-serif` 追加
- セクション見出し（「基本情報」「要件」「投稿企業情報」等）: `font-serif text-lg font-semibold`
- 差し戻し理由表示: `bg-red-50 border-red-200` 維持（エラー系セマンティック）
- その他: Step 3 と同じパターン適用

### Step 5: 詳細ページ — 求人審査

**ファイル**: `src/app/admin/job-postings/[id]/page.tsx`

変更内容:
- 戻るリンク: `hover:text-brand-primary` に統一
- ページ見出し（求人タイトル）: `font-serif` 追加
- セクション見出し: `font-serif text-lg font-semibold`
- 画像グリッド: スタイル維持（`rounded-lg object-cover`）
- アクションボタン（承認/差し戻し/掲載終了）: セマンティック色維持
- その他: Step 3 と同じパターン適用

### Step 6: クロスページ一貫性チェック + セルフレビュー

全7ファイルを横断して以下を確認:
- [ ] 全ページ見出しに `font-serif` が適用されている
- [ ] 全戻るリンクが `hover:text-brand-primary` に統一されている
- [ ] 全テーブルリンクが `text-brand-primary hover:underline` に統一されている
- [ ] 全モーダルオーバーレイが `bg-brand-primary/50` に統一されている
- [ ] 全フォーム入力が `focus:ring-brand-primary focus:border-brand-primary` に統一されている
- [ ] アクションボタンはセマンティック色を維持している
- [ ] diff にデバッグコードやスコープ外変更がない
- lint / type-check 通過
- ビルド確認: `npm run build`

**コミット**: `feat(task45-8): apply brand design to admin list and detail pages`

---

## 検証手順

1. `/admin/companies` — タブ、リンク、検索、バッジのブランド統一
2. `/admin/companies/[id]` — 見出し font-serif、戻るリンク、セクション見出し
3. `/admin/projects` — タブ badge、ステータス色の統一
4. `/admin/projects/[id]` — 承認/差し戻しフロー中のブランド一貫性
5. `/admin/job-postings` — 一覧の統一確認
6. `/admin/job-postings/[id]` — 画像グリッド + アクション群の表示
7. `/admin/antisocial-checks` — タブ、モーダル、アクションボタンの統一
