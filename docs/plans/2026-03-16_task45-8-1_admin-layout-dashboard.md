# Task 45-8-1: 管理画面ブランド適用 — 共有コンポーネント + ダッシュボード + ログイン

**日付**: 2026-03-16
**親Plan**: [docs/plans/2026-03-16_task45-8_admin-ui.md](./2026-03-16_task45-8_admin-ui.md)
**タグ**: admin, ui, brand, layout, dashboard, login
**ステータス**: 未着手

---

## 背景 / 目的

Task 45-8 の第1サブタスク。管理画面の「骨格」を構成する共有コンポーネント（Header, Sidebar）、
ダッシュボードホーム、ログイン画面にブランドデザインを適用する。

これらは全管理ページで共有されるため、最初に適用することで
後続のサブタスク（一覧・詳細ページ）のベースラインが確立される。

## 前提条件

- ブランドトークン定義済み（`src/app/globals.css`）
- フォント設定済み（Noto Sans JP / Noto Serif JP）
- 親Planの設計方針に従う

## 依存関係

- なし（最初のサブタスク）

---

## 対象ファイル（6ファイル）

| ファイル | 行数 | 現在のbrand使用数 | 変更規模 |
|---------|------|------------------|---------|
| `src/components/admin/AdminHeader.tsx` | 29 | 0 | 中 |
| `src/components/admin/AdminSidebar.tsx` | 124 | 1 | 中 |
| `src/app/admin/layout.tsx` | 32 | 0 | 小 |
| `src/app/admin/page.tsx`（ダッシュボード） | 97 | 1 | 中 |
| `src/app/admin/login/page.tsx` | 113 | 5 | 小 |
| `src/app/admin/login/layout.tsx` | 11 | 0 | 小 |

---

## 実装ステップ

### Step 1: AdminHeader ブランド適用

**ファイル**: `src/components/admin/AdminHeader.tsx`

変更内容:
- ヘッダー下部ボーダーに薄いブランドアクセント追加: `border-b border-stone-200` → `border-b border-brand-primary/20`
- ページタイトルに `font-serif` を追加（見出しの統一）
- 管理者名テキスト: `text-stone-500` のまま維持（情報表示のため控えめ）

### Step 2: AdminSidebar ブランド強化

**ファイル**: `src/components/admin/AdminSidebar.tsx`

変更内容:
- ロゴ/タイトル「建設円陣」: テキスト色を `text-white` → `text-brand-primary-light` または `text-white` のまま維持（ダーク背景では白の方が視認性が高い場合）
  - 判断基準: `stone-900` 背景上での視認性。`brand-primary-light`（#FEE2E2 = 薄ピンク）は十分目立つ
- サブタイトル「管理画面」: `text-stone-400` → 維持（控えめで適切）
- サイドバー上部に `border-t-2 border-brand-primary` を追加してブランドアクセントライン
- ログアウトボタンのホバー: 現状の `hover:text-white hover:bg-stone-800` を維持（ダーク系で適切）
- ナビゲーションアイコン: 現状維持（既に適切なアクティブ状態あり）

### Step 3: admin/layout.tsx 確認・微調整

**ファイル**: `src/app/admin/layout.tsx`

変更内容:
- 背景色確認: `bg-stone-50` が設定済みなら OK（off-white と同等）
- 変更不要の可能性が高い（確認のみ）

### Step 4: ダッシュボード stat cards ブランド統一

**ファイル**: `src/app/admin/page.tsx`

変更内容:
- stat card アイコン背景色の統一（5枚）:
  - 仮登録企業: `bg-amber-500` → `bg-brand-secondary`（金 #CA8A04）
  - 審査中案件: `bg-brand-primary`（深紅、維持）
  - 審査中求人: `bg-purple-500` → `bg-brand-primary`（深紅 = 審査系統一）
  - 反社チェック待ち: `bg-indigo-500` → `bg-brand-secondary`（金 = 要対応）
  - 登録企業総数: `bg-green-500` → `bg-stone-600`（ニュートラル）
- ページ見出し: `font-serif` が適用されていることを確認
- ウェルカムメッセージ: `text-stone-600` 維持

### Step 5: ログイン画面の最終調整

**ファイル**: `src/app/admin/login/page.tsx`

変更内容:
- 既にブランド適用済み（brand-primary ボタン、focus ring 等）
- ヘッダー見出しに `font-serif` が適用されていることを確認
- エラー表示: `bg-red-50 border-red-200 text-red-700` を維持（セマンティック）

**ファイル**: `src/app/admin/login/layout.tsx`

変更内容:
- 背景色: `bg-stone-100` → `bg-stone-50`（off-white に統一）

### Step 6: セルフレビュー + コミット

- lint / type-check 通過確認
- diff 読み（不要なデバッグコード、スコープ外変更の確認）
- ビルド確認: `npm run build`

**コミット**: `feat(task45-8): apply brand design to admin layout, dashboard, and login`

---

## 検証手順

1. `/admin/login` — ブランドカラーのボタン、font-serif ヘッダー、off-white 背景
2. `/admin` — stat cards がブランドパレットで統一されていること
3. 全ページ共通 — AdminHeader のアクセントライン、AdminSidebar のブランド強調
4. サイドバーのナビゲーション — アクティブ状態の `border-brand-primary` 維持確認
