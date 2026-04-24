# 17-3. 公開案件一覧カードを求人サイト風に寄せる

## 背景 / 目的

公開案件一覧 [projects/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/projects/page.tsx) は、現在のカードが機能的ではあるものの、見た目の印象がやや素朴で、旧求人サイト `job.kensetsu-engine.jp` のカードが持っていた「情報が整理されていて、少し強い訴求感がある」雰囲気とは離れている。

ユーザー要望は、旧求人サイトのカードを完全移植することではなく、**公開 `/projects` 一覧だけ先に、見た目の雰囲気を寄せる** ことにある。

このタスクでは、公開案件一覧カードを対象に、job サイトのカードが持つ以下の印象を転写する。

- タイトルの強弱がはっきりしている
- 情報ブロックが段で整理されている
- 会社情報がカード下部でまとまっている
- 右下の詳細導線が視線誘導として効いている

## 非ゴール

- `/projects/search` のカード改修
- 認証済みユーザー向け「自社案件一覧」のカード改修
- job サイトのデータ構造やコンポーネントの丸ごと移植
- サムネ画像や「注目求人」ラベルの追加
- 公開案件詳細ページの redesign

## 関連 Plan

- [2026-03-13_task17-project-search-browse.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-13_task17-project-search-browse.md)
- [2026-04-01_task17-2_project-list-card-ux-cleanup.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-01_task17-2_project-list-card-ux-cleanup.md)

## 参照元

- 旧求人サイトトップ: [engine/apps/job-site/src/app/page.tsx](/Users/uenoyama/claude_projects/enjine_app/engine/apps/job-site/src/app/page.tsx)
- 求人カード: [engine/apps/job-site/src/components/Jobs/Card/index.tsx](/Users/uenoyama/claude_projects/enjine_app/engine/apps/job-site/src/components/Jobs/Card/index.tsx)
- 会社情報ブロック: [engine/apps/job-site/src/components/Company/Card/index.tsx](/Users/uenoyama/claude_projects/enjine_app/engine/apps/job-site/src/components/Company/Card/index.tsx)

## 現状整理

現在の公開案件一覧カード [ProjectListCard.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/ProjectListCard.tsx) は、

- 1 枚の白カードに情報を素直に縦積み
- 会社情報は上部メタの一部
- 詳細導線はカード全体リンクのみ

という構成で、一覧比較には十分だが、job サイトのような「上段 / 中段 / 下段」のメリハリが弱い。

一方、job サイトのカードは、

- タイトル帯が強い
- 説明や主要条件がまとまりで見える
- 会社情報が独立した下段ブロック
- 右下に詳細導線の視覚的な終点がある

という特徴を持つ。

## 仕様方針

### 1. 対象は公開 `/projects` 一覧だけに絞る

今回の変更対象は [projects/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/projects/page.tsx) で `ProjectListCard` を使って描画している公開一覧のみとする。

### 2. job サイトの「構造感」を移植する

`ProjectListCard` を次の 3 層構造に寄せる。

- 上段: タイトル、掲載日
- 中段: 場所 / 期間 / 報酬 / 人数 / 職種タグ
- 下段: 会社情報 + 詳細を見る導線

### 3. 案件データに合わせて置き換える

job サイト固有の以下は持ち込まない。

- サムネ画像
- 給与モデル
- 雇用形態
- 注目求人ラベル

代わりに案件カードの既存データを使う。

- `location`
- `start_date` / `end_date`
- `compensation`
- `required_headcount`
- `required_job_categories`
- `company.name`
- `company.logo_url`

### 4. 雰囲気は寄せるが、現在のブランドトークンは維持する

`job.kensetsu-engine.jp` の赤系の強さや導線の作り方は参考にするが、現行 `enjine_app` の brand token を壊すような別テーマ化はしない。

## 実装対象

- [ProjectListCard.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/ProjectListCard.tsx)
- 必要に応じて [projects/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/projects/page.tsx) の grid gap / section spacing
- 関連 test:
  - [ProjectListCard.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/ProjectListCard.test.tsx)

## 実装ステップ

1. `ProjectListCard` を job サイト風の 3 層構造へ再構成する
2. 上段のタイトルと掲載日、下段の会社情報と詳細導線を明示的に分ける
3. 中段メタを「比較しやすい情報ブロック」に寄せる
4. 既存タグ圧縮ロジックは維持しつつ、見た目だけ強める
5. 必要なら公開一覧の grid 間隔を微調整する
6. 既存テストを更新し、公開一覧の回帰を確認する

## テスト計画

- `ProjectListCard` の unit test 更新
  - 会社情報ブロックがカード下部に出る
  - 詳細導線の文言が出る
  - 既存のタイトル / 報酬 / 人数 / タグ表示が壊れない
- 公開 `/projects` 一覧の表示回帰確認

## 受け入れ条件

- 公開 `/projects` 一覧カードが、job サイトのカードに近い構造感を持つ
- 見た目の印象は変わるが、案件一覧として必要な情報は減らない
- `/projects/search` や自社案件一覧には影響しない
- 既存の公開案件詳細リンクは維持される

## リスク / ロールバック

- job サイト寄せをやりすぎると、現行ブランドとの一貫性が崩れる
  - brand color token は現行系を維持する
- 情報の並べ替えで可読性が下がる可能性
  - データ項目は増やさず、構造だけ整理する

ロールバックは [ProjectListCard.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/ProjectListCard.tsx) を戻せば足りる。API / DB 変更は伴わない。
