# Task 45-2: Tailwind/CSS基盤設定（カラートークン・フォント・グローバルスタイル）

**日付**: 2026-03-16
**親タスク**: 45. UIブランディング統一
**タグ**: tailwind, css, design-system, brand, fonts, color-tokens
**ステータス**: 実装済み（事後Plan作成）

---

## 背景 / 目的

UIブランディング統一（Task 45）の基盤タスク。Next.js のデフォルトスキャフォールド（Geist フォント、白背景、ダークモード対応）を、「建設円陣」ブランドのデザインシステム基盤に置き換える。

具体的には以下を確立する:
1. ブランドカラートークン（深紅 + 金）の CSS カスタムプロパティ定義
2. 日本語フォント（Noto Sans JP / Noto Serif JP）への切り替え
3. off-white 背景 + ダークモード削除
4. Tailwind v4 の `@theme inline` によるユーティリティクラス化
5. セマンティックカラー（success/warning/error/info/LINE green）の定義
6. デザインシステムテストによる回帰防止

このタスクは後続の全 UI タスク（45-3〜45-9）の基盤となる。

## 非ゴール

- 個別コンポーネントへのブランド適用（45-3 以降で対応）
- ダークモード対応（ライトテーマのみの方針）
- コンポーネントライブラリ（shadcn/ui 等）の導入
- engine/apps/ 配下のレガシーアプリへの適用（別プロジェクト）
- レスポンシブデザイン（Task 27 で対応済み）
- Tailwind プラグインの追加

## 関連する過去plan

- `docs/plans/2026-03-16_task45-1_design-system.md` — **Plan ファイル未作成**（Task 45-1 もPlanなしで実装された可能性）
- `docs/plans/2026-03-16_task45-6_project-job-search-ui.md` — ブランドカラー定義を前提として参照
- `docs/plans/2026-03-16_task45-7_message-notification-profile-ui.md` — ブランドカラー定義を前提として参照
- `docs/plans/2026-03-16_task45-8-1_admin-layout-dashboard.md` — ブランドカラー定義を前提として参照
- `docs/plans/2026-03-16_task45-9_public-seo-landing-ui.md` — ブランドカラー定義を前提として参照

## 前提条件・制約

1. **Tailwind CSS v4.2.1** — CSS-first 構成。`tailwind.config.ts` は不要、`globals.css` 内で `@theme inline` を使用
2. **@tailwindcss/postcss v4.2.1** — `postcss.config.mjs` で設定済み
3. **Next.js 16.1.6** — App Router、Turbopack（dev デフォルト）
4. **Tailwind v4 + Turbopack の制約**: `source(none)` + `@source` が必須（node_modules 内の `env()` ユーティリティを Turbopack CSS パーサーが解析不能になる問題の回避）
5. **requirements.md / design.md にブランドガイドラインなし** — 機能要件のみ。色・フォント・デザイントークンは本タスクで独自設計
6. **engine/apps/ は別のスタイリング体系** — Tailwind v2 + daisyUI。本タスクのスコープ外

## 設計方針

### 採用案: CSS カスタムプロパティ + @theme inline（Tailwind v4 ネイティブ）

**理由:**
- Tailwind v4 では `tailwind.config.ts` を必要とせず、CSS 内で完結する `@theme inline` ディレクティブでカスタムカラーをユーティリティクラスに登録できる
- `:root` で CSS カスタムプロパティを定義 → `@theme inline` で Tailwind カラーにマッピング → `bg-brand-primary` 等のクラスが生成される
- 1 ファイル（`globals.css`）で完結し、設定の分散を防ぐ

**カラーパレット設計:**
- **深紅 #BB0000**: 建設業の力強さ・信頼性。プライマリアクション、CTA に使用
- **金 #CA8A04**: 品質・実績。セカンダリアクセント、バッジ・統計に使用
- **stone パレット**: Tailwind 標準の warm gray。off-white 背景 (#FAFAF9 = stone-50) と相性が良い
- **セマンティックカラー**: Tailwind 標準色に準拠（green-600, yellow-600, red-600, blue-600 相当）。状態表示に使用
- **LINE green #06C755**: LINE ログイン CTA ボタン専用

**フォント設計:**
- **Noto Sans JP**: 本文・UI テキスト。`--font-sans` に登録。weight: 300/400/500/700
- **Noto Serif JP**: 見出し・ブランドテキスト。`--font-serif` に登録。weight: 500/600/700
- `next/font/google` で最適化（self-hosted、`display: swap`）

### 見送った案

**案A: tailwind.config.ts でカスタムカラーを定義**
- 却下理由: Tailwind v4 では非推奨。CSS-first アプローチが公式推奨
- v4 では `@theme inline` が設定ファイルの代替

**案B: CSS Modules / styled-components の併用**
- 却下理由: Tailwind ユーティリティのみで十分。スタイリング手法の混在は保守性を下げる

**案C: ダークモードを残して後で対応**
- 却下理由: 建設業 SaaS としてダークモードの優先度は低い。デフォルトの中途半端なダークモード CSS を残すと、後続タスクで `prefers-color-scheme` 分岐が混入するリスク

**案D: Inter / Geist フォントを維持して日本語フォールバック**
- 却下理由: 欧文フォントのフォールバックで日本語表示すると字間・行間が不自然。日本語ネイティブフォント一択

## 影響範囲

| ファイル | 変更種別 | 内容 |
|----------|----------|------|
| `src/app/globals.css` | **書き換え** | カラートークン定義、@theme inline、フォント参照、ダークモード削除 |
| `src/app/layout.tsx` | **書き換え** | Geist → Noto Sans JP / Noto Serif JP、metadata 更新、lang="ja" |
| `src/app/__tests__/design-system.test.ts` | **新規** | デザインシステム回帰テスト（20 assertions） |
| `package.json` | **変更** | vitest 追加（テスト基盤） |

計: 書き換え 2 + 新規 1 + 依存追加 1 = **4 ファイル**

**関連修正（後続コミット）:**
| コミット | 内容 |
|----------|------|
| `e7dfa70` | `source(none)` + `@source` 追加（Turbopack env() パースエラー回避） |

## 実装ステップ

### Step 1: globals.css のブランドカラー定義 [コミットポイント]

1. `:root` に CSS カスタムプロパティを定義:
   - `--background: #FAFAF9`（off-white、stone-50 相当）
   - `--foreground: #292524`（stone-800 相当）
   - `--brand-primary: #BB0000` / `--brand-primary-hover: #9A0000` / `--brand-primary-light: #FEE2E2`
   - `--brand-secondary: #CA8A04` / `--brand-secondary-hover: #A16207` / `--brand-secondary-light: #FEF9C3` / `--brand-secondary-text: #92400E`
2. `@theme inline` ブロックで Tailwind ユーティリティにマッピング:
   - `--color-brand-primary` 〜 `--color-brand-secondary-text`
   - `--color-success` / `--color-warning` / `--color-error` / `--color-info` / `--color-line-green`
   - `--font-sans: var(--font-noto-sans-jp)` / `--font-serif: var(--font-noto-serif-jp)`
3. `@media (prefers-color-scheme: dark)` ブロックを削除
4. `body` のフォント指定を `var(--font-noto-sans-jp), sans-serif` に変更

### Step 2: layout.tsx のフォント・メタデータ更新 [コミットポイント]

1. `Geist` / `Geist_Mono` の import を `Noto_Sans_JP` / `Noto_Serif_JP` に置換
2. フォント変数名を `--font-noto-sans-jp` / `--font-noto-serif-jp` に変更
3. フォント weight を明示指定（Sans: 300/400/500/700、Serif: 500/600/700）
4. `display: 'swap'` を設定（FOIT 防止）
5. `metadata` を更新:
   - `title`: "建設円陣 | 建設業マッチングプラットフォーム"
   - `description`: "建設円陣は、建設業の企業と職人をつなぐマッチングプラットフォームです。"
6. `<html lang="en">` → `<html lang="ja">`

### Step 3: デザインシステムテスト作成 [コミットポイント]

1. `src/app/__tests__/design-system.test.ts` を新規作成
2. vitest でファイル内容ベースのアサーション:
   - globals.css: 全カラートークンの存在確認（7 brand + 5 semantic = 12 assertions）
   - globals.css: off-white 背景、ダークモード非存在、Geist 非参照（3 assertions）
   - layout.tsx: Noto フォント import 確認、Geist 非存在、lang="ja"、建設円陣タイトル（5 assertions）
3. `package.json` に vitest 依存を追加

### Step 4: Tailwind v4 source(none) 対策 [後続修正]

1. `@import "tailwindcss"` → `@import "tailwindcss" source(none)`
2. `@source "../../src"` を追加
3. Turbopack の CSS パーサーが node_modules 内の `env()` でクラッシュする問題を回避

### Step 5: セルフレビュー

- lint / type-check 通過確認
- vitest テスト全通過確認
- diff 読み（不要コード、スコープ外変更の確認）
- ビルド確認: `npm run build`

**コミット**: `feat(task45-2): apply brand design system to Tailwind/CSS foundation`

## リスクとロールバック

| リスク | 影響 | 対策 |
|--------|------|------|
| Tailwind v4 の `@theme inline` 構文が不安定 | ビルドエラー | v4.2.1 で安定。公式ドキュメント準拠 |
| Noto フォントの大きなバンドルサイズ | LCP 低下 | `next/font/google` の最適化（subset + swap）で軽減 |
| `source(none)` 未設定で Turbopack クラッシュ | dev サーバー起動不可 | Step 4 で対策（実際に発生し修正済み） |
| ダークモード削除で一部ユーザーに眩しい | UX 低下 | 建設業 SaaS では業務時間中の利用が主。off-white 背景で緩和 |

**ロールバック**: `git revert e3466bc e7dfa70` で即座に Geist + 白背景 + ダークモードに戻せる。DB 変更なし。

## テスト計画

1. **静的チェック**: `npm run lint && npm run type-check`
2. **デザインシステムテスト**: `npx vitest run src/app/__tests__/design-system.test.ts`（20 assertions）
3. **ビルド確認**: `npm run build`（Tailwind v4 CSS 生成が正常に完了すること）
4. **目視確認**: off-white 背景、日本語フォント表示、ダークモード無効化

## 未決事項

- **セマンティックカラーの利用率が低い**: `success` / `warning` / `error` / `info` は定義済みだが、コンポーネントでは直接 Tailwind 標準色（`green-*`, `red-*` 等）を使用しているケースが多い。統一するかは後続タスクで判断
- **`--font-mono` の削除**: Geist Mono を削除した際に `--font-mono` の代替を定義していない。コードブロック表示が必要になった場合に追加が必要

---

## 実装乖離チェック結果

### 対象コミット

| コミット | 日付 | 内容 |
|----------|------|------|
| `e3466bc` | 2026-03-16 11:34 | メイン実装（globals.css + layout.tsx + テスト） |
| `e7dfa70` | 2026-03-16 12:33 | Tailwind v4 source(none) 修正 |
| `bb9e042` | 2026-03-16 12:02 | 45-2/45-3 マージコミット |

### ステップ別チェック

| Plan ステップ | 実装状態 | 詳細 |
|---------------|----------|------|
| Step 1: globals.css カラートークン定義 | ✅ 実装済み | `:root` に7つの brand トークン + `@theme inline` に7つの brand マッピング + 5つの semantic カラー。Plan 通り |
| Step 2: layout.tsx フォント・メタデータ | ✅ 実装済み | Geist → Noto 置換、weight 指定、display:swap、metadata 更新、lang="ja"。Plan 通り |
| Step 3: デザインシステムテスト | ✅ 実装済み | 20 assertions。後に 45-7 で NotificationBell テスト（4 assertions）が追加され現在は計 24 assertions |
| Step 4: source(none) 対策 | ✅ 実装済み | `e7dfa70` で修正。globals.css の1行目が `@import "tailwindcss" source(none);` + `@source "../../src";` |
| Step 5: セルフレビュー | ✅ 実施済み | コミットメッセージとビルド成功から推定 |

### Plan に含まれるべきだが実装されていない項目

| 項目 | 状態 | 影響 |
|------|------|------|
| **なし** | — | メイン実装は Plan のスコープを全てカバー |

### 実装されているが Plan の想定と異なる実装

| 項目 | Plan 想定 | 実際の実装 | 評価 |
|------|-----------|-----------|------|
| `source(none)` のタイミング | Step 4 として計画 | 別コミット `e7dfa70` で後追い修正 | **許容**: 実行時に発覚した問題の修正。事前に予測困難 |
| マージコミット `bb9e042` | 単独コミットを想定 | 45-2 と 45-3 が1つのマージコミットに混在 | **軽微な懸念**: revert 時に 45-2 だけ戻すのが困難。ただし実害は小さい |

### 品質・設計上の懸念点

| 懸念 | 深刻度 | 詳細 |
|------|--------|------|
| **セマンティックカラーが未活用** | 低 | `--color-success` / `--color-warning` / `--color-error` / `--color-info` を定義したが、コンポーネントでは `bg-green-*` / `bg-red-*` 等の Tailwind 標準色を直接使用。`bg-success` / `text-error` 等のセマンティッククラスは 0 件使用。定義と実際の利用にギャップがある |
| **`--color-line-green` のみ活用** | 低 | セマンティック 5 色のうち `line-green` だけが HeroSection で使用されている。他 4 色は「予約済みだが未使用」状態 |
| **`--font-mono` 未定義** | 低 | Geist Mono 削除時に mono フォント代替を設定していない。現時点でコードブロック UI がないため実害なし |
| **テストがファイル内容ベース** | 低 | CSS カスタムプロパティの「文字列存在」を確認するのみ。実際に Tailwind がクラスを生成するか、ブラウザで正しい色が描画されるかは未検証。ただし vitest の制約上妥当 |
| **45-2/45-3 マージコミットの混在** | 低 | `bb9e042` が 45-2 と 45-3 の変更を含む。git bisect や revert 時に粒度が粗い |

### 総合評価

**実装は Plan のスコープを忠実にカバーしており、重大な乖離はない。**

- 全カラートークン（brand 7 + semantic 5 = 12）が正しく定義・マッピングされている
- フォント切り替え、メタデータ更新、ダークモード削除が完了
- テストで回帰防止が確立されている
- `source(none)` 修正は Tailwind v4 + Turbopack 環境の既知問題への適切な対応
- セマンティックカラーの未活用は今後の統一タスクで解決可能な軽微な課題
