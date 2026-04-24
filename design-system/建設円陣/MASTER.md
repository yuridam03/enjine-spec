# 建設円陣 Design System Master

## 目的

この文書は、`enjine_app` における建設円陣ブランドの正規デザインガイドを定義する。
Task 45-1 の成果物として、参照サイト `kensetsu-engine.jp` のブランドトーンを、実装可能なトークン・書体・素材・コンポーネント指針へ落とし込んだ。

## 正規の参照元

- Task plan: `docs/plans/2026-03-16_task45-1_design-system.md`
- 参照サイト要約: `docs/reference-site/`
- 参照サイト保存データ: `docs/reference-site/raw/`
- 実装トークン: `src/app/globals.css`
- 実装フォント設定: `src/app/layout.tsx`
- ブランド素材: `public/images/brand/`

## ブランド素材

### 採用素材

| 用途 | 採用ファイル | 実体 | 元ソース |
|------|-------------|------|---------|
| ロゴ | `public/images/brand/enjin-logo.webp` | 縦組みロゴ | `https://kensetsu-engine.jp/images/61/T7oA3hxjke.webp` |
| 判子モチーフ | `public/images/brand/enjin-seal.png` | 円形の印章アイコン | `https://kensetsu-engine.jp/images/61/tCs2TCg3ls.png` |

### 素材メモ

- `enjin-logo.webp` は 195x161 の小さめ素材なので、ヘッダーや認証画面では適切に余白を確保して使う。
- `enjin-seal.png` は favicon 由来の 100x100 素材だが、45 系では「印章モチーフの正」として扱う。
- クライアントから高解像度の毛筆ロゴや印章データが届いた場合は、この 2 ファイルを置換してよい。
- 取得時点のローカル保存元は `docs/reference-site/raw/top/kensetsu-engine.jp/images/61/`。

### 再取得手順

参照サイトを取り直す時は次を使う。

```bash
scripts/save-reference-site.sh fetch top
scripts/save-reference-site.sh fetch-all
```

保存先は `docs/reference-site/raw/<slug>/`。

## カラートークン

現在の実装正は `src/app/globals.css`。ブランド色は次を基準にする。

| Token | Value | 用途 |
|------|------|------|
| `--brand-primary` | `#BB0000` | メイン CTA、重要アクション、強調 |
| `--brand-primary-hover` | `#9A0000` | Primary hover |
| `--brand-primary-light` | `#FEE2E2` | 薄い強調背景、pill 背景 |
| `--brand-secondary` | `#CA8A04` | 装飾ライン、バッジ背景、アクセント |
| `--brand-secondary-hover` | `#A16207` | Secondary hover |
| `--brand-secondary-light` | `#FEF9C3` | 補助背景 |
| `--brand-secondary-text` | `#92400E` | 金系テキスト用 |
| `--background` | `#FAFAF9` | ページ背景 |
| `--foreground` | `#292524` | 基本文字色 |

### 運用ルール

- 金色は装飾優先。白背景テキストには `--brand-secondary-text` を使う。
- ニュートラルは cold gray ではなく stone 系を優先する。
- 「建設円陣」文脈の主要 CTA は原則 `brand-primary` を使う。

## タイポグラフィ

### 正規方針

| 用途 | フォント | 実装場所 |
|------|---------|---------|
| 見出し | Noto Serif JP | `src/app/layout.tsx` |
| 本文 | Noto Sans JP | `src/app/layout.tsx` |
| コード | Geist Mono | 既存維持 |

### 実装メモ

- 当初 Plan では `next/font/google` を想定していたが、build の外部依存を避けるため、現在は `next/font/local` を正とする。
- フォントファイルは `public/fonts/` に同梱済み。
- `body` の既定フォントは `Noto Sans JP`。
- ブランド見出し、認証タイトル、主要ヒーロー見出しでは `font-serif` を積極使用する。

## コンポーネント指針

### ボタン

- Primary: 深紅背景 + 白文字
- Secondary: 白背景 + 深紅文字 + 深紅ボーダー
- Ghost: stone 系文字 + 透過背景
- LINE: `#06C755`

### カード

- 白背景
- `stone-200` ボーダー
- 角丸 12px 前後
- hover は border / shadow の軽い変化に留める
- 必要に応じて上端に 2px の赤または金ラインを置く

### バッジ

- 本登録/強調系は `brand-primary-light` + `brand-primary`
- 審査中/注意系は `brand-secondary-light` + `brand-secondary-text`
- pill 形状を優先

### ナビゲーション

- 公開導線は白地 + stone border
- 管理画面は stone-900 ベースに赤アクセント
- ロゴは左上起点で、周囲に十分な breathing room を取る

## レイアウト原則

- 背景は `stone` 系の暖色寄りニュートラル
- コンテンツ幅は `max-w-6xl` 前後を基準
- 余白は広めに取り、安価な SaaS 画面の密度に寄せない
- ブランド訴求が強い画面では、赤の面積を増やすより、白地に赤/金を点で置く

## 実装上の正

45-1 時点で次が「実装済みの正」。

- 色トークン: `src/app/globals.css`
- フォント: `src/app/layout.tsx`
- ブランド素材: `public/images/brand/`

以後の 45-x タスクでは、この文書と上記ファイルを優先して参照する。

## 差し替えルール

- 新しいブランド素材が届いた場合は、既存パスを維持したままファイルだけ差し替える。
- 色変更が必要な場合は、まず `globals.css` の変数を更新し、この文書のトークン表を追従させる。
- 画面ごとの例外色を増やす前に、既存トークンで吸収できないかを確認する。

## 非ゴール

- この文書は UI 全ページの最終完成見本ではない。
- アニメーション、細かい micro-interaction、広告バナーの完全再現は対象外。
- 参照サイトの Livewire 実装や DOM 構造を模倣することも対象外。
