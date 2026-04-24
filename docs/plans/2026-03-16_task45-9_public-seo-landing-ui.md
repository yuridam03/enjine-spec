# Task 45-9: 公開SEOページ・トップページUI適用

## 背景/目的

デザインシステム（Task 45-1〜45-5）が実装済みであり、ブランドカラー（深紅 `#BB0000` + 金 `#CA8A04`）、Noto フォント、off-white 背景、stone ニュートラルが全コンポーネントに適用されている。

本タスクでは、トップページ（`/`）をデフォルトの Next.js テンプレートから建設業マッチングプラットフォームとしての本格的なランディングページに刷新し、公開SEOページとの一貫したブランド体験を実現する。

現在の `/` は Next.js の初期テンプレートそのままであり、サービスの価値を伝える機能を持たない。ランディングページとしてヒーローセクション・サービス概要・CTA・信頼性訴求を備えた構成に書き換える。

## 非ゴール

- 公開SEOページ（企業一覧・企業詳細・案件一覧・案件詳細）の大幅リデザイン（既にブランド適用済み）
- OGP画像の動的生成
- GA4/アナリティクスの導入
- 利用規約・プライバシーポリシーページの作成
- アニメーション・マイクロインタラクション（初期リリースでは静的で十分）
- 多言語対応
- 実際の統計データAPI連携（プレースホルダー値を使用）

## 関連する過去plan

- `2026-03-14_public-seo-foundation.md` — Task 36: 公開ページ基盤（`(public)` ルートグループ、PublicHeader/PublicFooter、ミドルウェア）
- `2026-03-14_public-listing-sitemap.md` — Task 39: 一覧ページ・sitemap・robots.txt
- `2026-03-14_company-public-page.md` — Task 37: 企業紹介ページ
- Task 45-1〜45-5 — デザインシステム実装（ブランドカラー・フォント・コンポーネント適用）

## 前提条件・制約

1. **デザインシステム実装済み**: ブランドカラー・フォント・コンポーネントが `globals.css` と全コンポーネントに適用済み
2. **公開ページ基盤実装済み**: `(public)` ルートグループ、PublicHeader/PublicFooter、ミドルウェアの `isPublicRoute` が動作中
3. **ルート `/` は `(public)` ルートグループ外**: `src/app/page.tsx` は直接ルートレイアウトの子。`(public)/layout.tsx` の PublicHeader/PublicFooter は自動適用されない → 手動で PublicHeader/PublicFooter を含める必要がある
4. **ルートレイアウトの認証ヘッダー問題**: `layout.tsx` は `user && user.phone_verified` の場合にアプリヘッダー（NotificationBell）を表示。ランディングページで二重ヘッダーを避けるため、認証済みユーザーはリダイレクトする
5. **CTA導線**: `/auth/login` → LINEログイン。認証済みユーザーは `/dashboard` または `/auth/register` にリダイレクト済み
6. **sitemap.ts**: 既に `/` を静的ページとして含んでいる（変更不要）
7. **robots.ts**: 変更不要

## 設計方針

### 採用案: ランディングページをセクション分割コンポーネントとして構築

**ページ構成:**

```
PublicHeader（既存コンポーネント再利用）
├── HeroSection（ヒーロー）
├── FeaturesSection（サービス特徴 × 3）
├── HowItWorksSection（利用の流れ）
├── StatsSection（信頼性訴求・数値）
└── CTASection（最終CTA）
PublicFooter（既存コンポーネント再利用）
```

**認証リダイレクト（二重ヘッダー防止）:**

`src/app/page.tsx` で認証状態をチェックし、phone_verified 済みユーザーをリダイレクト:

```typescript
const user = await getCurrentUser()
if (user && user.phone_verified) {
  redirect(user.company_id ? '/dashboard' : '/auth/register')
}
```

これにより:
- 未認証ユーザー → ランディングページ表示（PublicHeader + 各セクション + PublicFooter）
- phone_verified 済み + company_id あり → `/dashboard` リダイレクト
- phone_verified 済み + company_id なし → `/auth/register` リダイレクト
- ルートレイアウトの NotificationBell ヘッダーは `user && user.phone_verified` 条件 → リダイレクトされるため表示されない

**PublicHeader/PublicFooter の利用:**

`(public)` レイアウト外のため、PublicPageWrapper は使わず直接 PublicHeader/PublicFooter をインポートして配置する。ランディングページはフルワイドのセクションを持つため、`(public)/layout.tsx` の `max-w-4xl` コンテナ制約を受けない方が良い。

**セクション別レイアウト:**

各セクションは独自の max-width と padding を持つ。ヒーローはフルワイド、他のセクションは `max-w-6xl mx-auto` で統一。

**ブランド適用ルール:**
- 見出し: `font-serif`（Noto Serif JP）
- 本文: デフォルト sans（Noto Sans JP）
- 主要CTA: `bg-brand-primary text-white hover:bg-brand-primary-hover`
- 副次CTA: `border border-brand-primary text-brand-primary hover:bg-brand-primary-light`
- アクセントカラー: `brand-secondary`（金）は信頼性バッジや統計数値に使用
- 背景: セクション交互に `bg-white` と `bg-background`（off-white #FAFAF9）

### 見送った案

**案A: ランディングページを `src/app/(public)/page.tsx` に配置**
- 却下理由: `src/app/page.tsx` と `src/app/(public)/page.tsx` は同一URL `/` に解決され、Next.js App Router でビルドエラー

**案B: 全セクションを `page.tsx` に直書き**
- 却下理由: 250+ 行になり可読性が低下。セクション単位でのメンテナンスが困難。抽出コストは低い

**案C: 認証済みユーザーにもランディングページを表示**
- 却下理由: ルートレイアウトの NotificationBell ヘッダーと PublicHeader が二重表示になる。認証済みユーザーにランディングページを見せる意義も薄い

**案D: ルートレイアウトを修正してパス別にヘッダーを制御**
- 却下理由: ルートレイアウトのロジック複雑化。リダイレクトで十分解決可能

## 影響範囲

| ファイル | 変更種別 | 内容 |
|----------|----------|------|
| `src/app/page.tsx` | **書き換え** | Next.js テンプレート → ランディングページ |
| `src/components/landing/HeroSection.tsx` | **新規** | ヒーローセクション |
| `src/components/landing/FeaturesSection.tsx` | **新規** | サービス特徴セクション |
| `src/components/landing/HowItWorksSection.tsx` | **新規** | 利用の流れセクション |
| `src/components/landing/StatsSection.tsx` | **新規** | 信頼性訴求セクション |

計: 新規4ファイル + 書き換え1ファイル = **5ファイル**

## 実装ステップ

### Step 1: ランディングページ用セクションコンポーネント作成

`src/components/landing/` ディレクトリに以下の4コンポーネントを作成:

**HeroSection.tsx:**
- Server Component（インタラクション不要）
- フルワイド背景（`bg-white`）
- 内部コンテナ: `max-w-6xl mx-auto px-4 py-16 md:py-24`
- レイアウト: テキスト左寄せ + 右側にイラスト/装飾エリア（初期はシンプルな幾何学パターンやブランドカラーのグラデーション装飾）
- メインコピー: `font-serif text-4xl md:text-5xl font-bold text-stone-900`「建設業の仲間を、ここで見つけよう」
- サブコピー: `text-lg text-stone-600`「企業と職人をつなぐマッチングプラットフォーム。信頼できるパートナーを見つけ、建設業界をもっと活発に。」
- 主要CTA: `bg-line-green text-white rounded-lg px-8 py-3 text-lg font-semibold`「LINEで無料登録」→ `/auth/login`（LINE ブランドカラー `#06C755` を使用。LINE ログインへの導線であることを視覚的に示す）
- 副次CTA: `border border-stone-300 text-stone-700 rounded-lg px-8 py-3`「企業を探す」→ `/companies`
- 全リンクは `next/link` の `Link` コンポーネントを使用（`<a>` ではなく）
- モバイル: CTA ボタンを縦並び、テキスト中央揃え

**FeaturesSection.tsx:**
- Server Component
- 背景: `bg-background`（off-white）
- セクション見出し: `font-serif text-2xl md:text-3xl font-bold text-center`「建設円陣の3つの特徴」
- 3カラムグリッド（モバイル1列、md以上3列）:
  1. **企業・職人を探せる**: SVGアイコン（Search） + 説明文「エリアや職種で建設企業を検索。実績や評価を見て、信頼できるパートナーを見つけられます。」
  2. **案件にマッチング**: SVGアイコン（Handshake） + 説明文「スキルや希望条件に合った案件を探して応募。企業からのスカウトも届きます。」
  3. **評価で信頼を構築**: SVGアイコン（Star） + 説明文「取引後の相互評価で信頼を可視化。本人確認・反社チェック済みの安心な取引環境。」
- 各カード: `bg-white rounded-xl p-6 shadow-sm` + アイコン（`text-brand-primary` 色）
- SVGアイコンには `aria-hidden="true"` を設定（装飾的アイコンのため）。テキストラベルが代替説明を提供

**HowItWorksSection.tsx:**
- Server Component
- 背景: `bg-white`
- セクション見出し:「ご利用の流れ」
- 2パターンを並列表示（タブ切替はクライアントコンポーネント化が必要になるため見送り）:
  - **企業の方**: ①無料で登録 → ②案件を投稿 → ③応募を確認・マッチング
  - **職人・協力会社の方**: ①無料で登録 → ②企業・案件を検索 → ③応募・取引開始
- 各ステップ: 番号（`bg-brand-primary text-white rounded-full w-8 h-8`）+ タイトル + 説明
- ステップ間: 接続線（ボーダーまたは矢印）
- モバイル: 縦並び（2パターン縦スタック）
- デスクトップ: 2カラム（左: 企業向け、右: 職人向け）

**StatsSection.tsx:**
- Server Component
- 背景: `bg-background`
- セクション見出し:「多くの建設企業に選ばれています」
- 3〜4つの統計数値（プレースホルダー）:
  - 「100+」登録企業数（`text-brand-secondary font-bold text-4xl`）
  - 「500+」公開案件数
  - 「98%」利用者満足度
- 数値は `brand-secondary`（金色）で表示、ラベルは `text-stone-600`
- **注意**: 値はハードコードのプレースホルダー。実際のデータ連携は将来タスク

**コミットポイント: ✅ ランディングページセクションコンポーネント作成**

### Step 2: `src/app/page.tsx` ランディングページ書き換え

既存の Next.js テンプレートを完全に書き換え:

```typescript
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { PublicHeader } from '@/components/public/PublicHeader'
import { PublicFooter } from '@/components/public/PublicFooter'
import { HeroSection } from '@/components/landing/HeroSection'
import { FeaturesSection } from '@/components/landing/FeaturesSection'
import { HowItWorksSection } from '@/components/landing/HowItWorksSection'
import { StatsSection } from '@/components/landing/StatsSection'

export default async function Home() {
  const user = await getCurrentUser()
  if (user && user.phone_verified) {
    redirect(user.company_id ? '/dashboard' : '/auth/register')
  }

  return (
    <>
      <PublicHeader />
      <main>
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <StatsSection />
        {/* Bottom CTA inline */}
        <section className="bg-brand-primary py-16">
          <div className="max-w-4xl mx-auto px-4 text-center">
            <h2 className="font-serif text-2xl md:text-3xl font-bold text-white">
              今すぐ始めよう
            </h2>
            <p className="mt-4 text-brand-primary-light">
              LINEアカウントで簡単登録。すぐに企業・案件を探せます。
            </p>
            <a href="/auth/login" className="...">LINEで無料登録</a>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  )
}
```

- SEOメタデータ: ルートレイアウトの `title`/`description` をそのまま使用（既に適切な値が設定済み）
- Bottom CTA セクションは独立コンポーネント化せず `page.tsx` にインライン（30行程度で抽出不要）
- Bottom CTA の「LINEで無料登録」ボタンも `bg-line-green` ではなく `bg-white text-brand-primary`（背景が `bg-brand-primary` のため白抜きボタン）
- `PublicPageWrapper` は使わない（フルワイドセクションのため `max-w-4xl` 制約を受けたくない）
- 全リンクに `next/link` の `Link` コンポーネントを使用
- `next.svg`, `vercel.svg` の import を削除（public/ のファイル自体はこのタスクでは削除しない。他のコードが参照していない確認が必要なため）

**コミットポイント: ✅ ランディングページ書き換え完了**

### Step 3: テスト・セルフレビュー

- `npm run lint` / `npm run type-check` 通過
- `npm test` — 既存テスト全通過
- ランディングページの動作確認:
  - 未認証で `/` → ランディングページ表示
  - 認証済み（phone_verified + company_id）で `/` → `/dashboard` リダイレクト
  - 認証済み（phone_verified, company_id なし）で `/` → `/auth/register` リダイレクト
- レスポンシブ確認:
  - モバイル（375px）: 単一カラム、CTA 縦並び
  - タブレット（768px）: 適切なレイアウト遷移
  - デスクトップ（1280px）: マルチカラムグリッド
- ブランド一貫性確認:
  - PublicHeader/PublicFooter が正しく表示
  - ブランドカラー（深紅 + 金）が適切に使用
  - font-serif / font-sans の使い分け
- diff 読み:
  - 不要なデバッグコード残存なし
  - ハードコード URL なし（`/auth/login`, `/companies` 等の内部パスは OK）
  - import 漏れなし
- codex-delegate コードレビュー（中規模変更のため実施）

**コミットポイント: ✅ テスト通過・セルフレビュー完了**

## リスクとロールバック

| リスク | 影響 | 対策 |
|--------|------|------|
| 認証リダイレクトで `/` が dynamic rendering になる | ISR 不可、毎リクエスト SSR | ランディングページは軽量（DBクエリなし、`getCurrentUser` のみ）。パフォーマンス影響は最小限 |
| PublicHeader のハンバーガーメニューが root layout と競合 | 二重メニュー表示 | 認証済みユーザーはリダイレクトするため root layout のアプリヘッダーは表示されない |
| 統計数値がハードコード | 実態と乖離 | 初期リリースでは問題なし。将来タスクで API 連携 |
| ランディングページのコピーが建設業ドメインに不適切 | ユーザーの信頼低下 | 汎用的な表現を避け、建設業特有の用語（職人、案件、協力会社）を使用 |
| Next.js テンプレートの画像（next.svg, vercel.svg）が残る | public/ に不要ファイル | page.tsx からの参照削除で十分。画像ファイル自体は他で使われていなければ削除 |

**ロールバック:** `git revert` で全変更を戻せる。DBスキーマ変更なし。既存の公開ページ（企業一覧・案件一覧等）に影響なし。

## テスト計画

### 静的チェック
- lint / type-check 全通過

### 既存テスト
- 全既存テスト通過（回帰なし）

### 手動検証
- 未認証アクセスでランディングページ表示
- 認証済みアクセスでリダイレクト
- 全セクション（Hero, Features, HowItWorks, Stats, CTA）の表示確認
- PublicHeader / PublicFooter の正常動作
- CTA リンク先（`/auth/login`, `/companies`）の遷移確認
- レスポンシブ 3 ブレイクポイント確認

### コードレビュー
- codex-delegate `--role code-reviewer` 実施

## 分割判断

- 実装ステップ: **3ステップ**
- 推定変更ファイル: **5ファイル**（新規4 + 書き換え1）
- → 6ステップ以下 かつ 6ファイル以下 → **分割不要**

## codex-delegate レビュー結果（2026-03-16）

**codex-delegate 認証トークン期限切れのため実行不可。** セルフレビューで代替。

### セルフレビュー指摘と対応:

1. ✅ **HowItWorksSection の表示方式が曖昧**（「タブ or 並列」）→ 並列表示に決定。タブはクライアントコンポーネント化が必要で複雑化するため見送り
2. ✅ **SVGアイコンのアクセシビリティ** → `aria-hidden="true"` 指定を明記
3. ✅ **LINE CTA ボタンの色** → LINE ブランドカラー `bg-line-green` を使用するよう明記（LINE ログインへの導線を視覚的に示す）
4. ✅ **`<a>` vs `<Link>`** → 全内部リンクに `next/link` の `Link` を使用するよう明記
5. ✅ **Bottom CTA のボタンスタイル** → 背景が `bg-brand-primary` なので白抜きボタンに変更
6. ✅ **Next.js テンプレート画像の扱い** → import 削除を明記、public/ ファイル削除は別途確認

## 未決事項

1. **ヒーローセクションのビジュアル**: 初期リリースではテキスト + CTA + シンプルな装飾。本格的なイラスト/写真は別途デザイナーと要相談
2. **統計数値の実データ化タイミング**: 将来タスクで DB から実数を取得する API を実装
3. **利用規約・プライバシーポリシーページ**: PublicFooter のリンク先が `#`（プレースホルダー）。別タスクで対応
4. **A/B テスト**: CTAのコピーやレイアウトの最適化は GA4 導入後
