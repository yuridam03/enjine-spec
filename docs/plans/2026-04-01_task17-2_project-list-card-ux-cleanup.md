# 17-2. 案件一覧カード UI 整理（情報圧縮 / カテゴリ表示正規化）

## 背景 / 目的

公開案件一覧 [projects/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/projects/page.tsx) と案件検索 [search/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/search/page.tsx) のカードは、いずれも `required_job_categories` をそのまま全表示している。

現状のカードは以下の問題を持つ。

- タグが多すぎてカード高さが暴れ、一覧の比較性が失われている
- `消防・防災工事_...` のような legacy ラベル接頭辞が繰り返され、視認性が悪い
- 一覧で判断すべき主要情報よりもカテゴリ羅列が強く見える
- 公開一覧と検索一覧でカード構造が揃っておらず、体験が分断されている

このタスクでは、案件一覧カードを「詳細ダンプ」ではなく「比較・選択 UI」に戻す。公開一覧と検索一覧のカード骨格を揃え、カテゴリ表示を圧縮し、カード高さのばらつきを抑える。

## 非ゴール

- 案件詳細ページの全面 redesign
- `required_job_categories` の DB 値そのものの再設計
- 案件検索 API / フィルタ仕様の変更
- ranking / sort ロジックの変更

## 関連 Plan

- [2026-03-13_task17-project-search-browse.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-13_task17-project-search-browse.md)
- [2026-03-30_task17-1_project-navigation-separation.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-30_task17-1_project-navigation-separation.md)

## 現状整理

対象コンポーネント:

- [ProjectListCard.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/ProjectListCard.tsx)
- [SearchProjectCard.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/projects/SearchProjectCard.tsx)

現状はいずれも `required_job_categories` を全件チップ表示している。

一覧カードに必要な判断材料は限定的であり、現時点では以下が優先される。

1. タイトル
2. 会社名
3. エリア
4. 報酬
5. 主分類

それ以外のカテゴリ詳細は詳細画面へ逃がす方がよい。

## 仕様方針

### 1. カード骨格を固定する

公開一覧と検索一覧のカードを、以下の近い骨格へ揃える。

- 上段: タイトル、補助メタ（更新日など）
- 中段: 会社名、エリア、期間、報酬、人数など主要メタ
- 下段: 圧縮済みカテゴリ表示

タイトルは 2 行まで、会社名と主要メタは 1 行優先で clamp する。

### 2. カテゴリ表示を圧縮する

一覧カードでは `required_job_categories` をそのまま全表示しない。

- 主カテゴリを 1 件表示
- 補助カテゴリを最大 2 件まで表示
- 超過分は `+N` 形式でまとめる

例:

- `消防・防災工事`
- `自火報`
- `点検保守`
- `+3`

### 3. legacy 接頭辞を UI 表示用に短縮する

`土木工事_土工_公共_道路_舗装_アスファルト` のような値を、そのまま badge で出さない。

一覧 UI 用 helper を追加し、

- 親カテゴリ: 1 回だけ抽出
- 子カテゴリ: 後半の有意味な語だけ出す
- 同一接頭辞の重複は抑制

を行う。

内部の元配列は保持し、フィルタ・詳細・DB 値は変えない。

### 4. カード高さの暴れを防ぐ

- タイトル 2 行 clamp
- タグ領域は 1 段 or 2 段上限
- 説明文は一覧カードでは出さない
- CTA / フッター位置はできるだけ揃える

完全固定高までは必須にしないが、「極端に縦長なカード」は解消する。

## 実装対象

- 一覧カード用カテゴリ整形 helper の追加
- 公開案件一覧カードの表示整理
- 検索一覧カードの表示整理
- 必要に応じた badge / chip 文言調整
- 回帰テスト追加

想定ファイル:

- [ProjectListCard.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/ProjectListCard.tsx)
- [SearchProjectCard.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/projects/SearchProjectCard.tsx)
- `src/lib/projects/*` もしくは `src/lib/public/*` の helper
- 関連 unit test

## 実装ステップ

1. `required_job_categories` の UI 表示整形 helper を追加する
2. 主カテゴリ / 補助カテゴリ / 余剰件数へ分解する
3. 公開案件一覧カードに helper を適用し、タイトル・メタ・カテゴリ構造を整理する
4. 検索一覧カードにも同じ表示ルールを適用する
5. line-clamp / chip 上限でカード高さの暴れを抑える
6. 長いカテゴリ値、接頭辞重複、過剰タグ件数の回帰テストを追加する

## テスト計画

- `ProjectListCard` の unit test
  - カテゴリ多数でも全件 badge を出さない
  - 主カテゴリ + 補助 2 + `+N` になる
  - 長い legacy ラベルをそのまま連打しない
- `SearchProjectCard` の unit test
  - 同様の圧縮表示
  - タイトル / 主要メタは残る
- 必要なら snapshot ではなく文言 / 要素数ベースで検証

## 受け入れ条件

- 公開案件一覧と検索一覧のカードで、カテゴリ全件 badge 表示がなくなる
- `消防・防災工事_...` のような接頭辞重複が一覧上で解消される
- カードごとの高さの極端なばらつきが解消される
- タイトル / 会社名 / エリア / 報酬 / 主分類が一目で把握できる
- 詳細へ入らなくても「比較のための最小判断」がしやすくなる

## リスク / ロールバック

- カテゴリ圧縮で情報が足りないと感じるユーザーが出る可能性
  - 一覧では圧縮し、詳細では完全表示を維持する
- helper の短縮が aggressive すぎると分類が伝わらない可能性
  - 最初は conservative に短縮し、親カテゴリを必ず 1 つ残す

ロールバックは、カード表示 helper 適用を戻せばよい。DB / API 変更は伴わない。
