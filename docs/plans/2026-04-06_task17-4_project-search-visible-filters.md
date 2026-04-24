# 17-4. 案件を探すページのフィルター導線を常設化する

## 背景 / 目的

認証済みユーザー向けの案件探索ページ [page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/projects/search/page.tsx) には検索フィルター自体は存在するが、初期表示では折りたたまれており、画面を開いた時に「絞り込みできるページ」と認識しづらい。

上長からも「今の仕事を探すページがフィルターとかない」と指摘が入っており、現状は機能の有無ではなく、**探索導線としての見え方が弱い** のが問題になっている。

このタスクでは、既存の検索 API / クエリパラメータを変えずに、`/projects/search` のフィルター UI を上部常設の探索導線へ寄せ、参考フローのように「まず条件を選んで探す」体験を明示する。

## 非ゴール

- `GET /api/projects/search` の検索条件追加
- 公開 `/projects` 一覧のフィルター拡張
- `SearchProjectCard` の全面リデザイン
- DB スキーマ変更
- 応募導線や案件詳細権限の変更

## 関連する過去 plan

- [2026-03-13_task17-project-search-browse.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-13_task17-project-search-browse.md)
- [2026-03-30_task17-1_project-navigation-separation.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-30_task17-1_project-navigation-separation.md)
- [2026-03-16_task45-6_project-job-search-ui.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-16_task45-6_project-job-search-ui.md)

## 前提条件・制約

- 対象は認証済みユーザー向け ` /projects/search ` のみ
- 既存の検索クエリは `jobCategory`, `location`, `compensationMin`, `compensationMax`, `dateFrom`, `dateTo`, `sort`, `cursor`
- 検索 API はすでに存在するため、UI は URL パラメータと同期する形を維持する
- 既存ブランドトークンと `stone` ベースの UI は維持し、外部サイトの色味を直接移植しない

## 設計方針

### 1. フィルターは初期表示で常に見せる

`ProjectSearchFilter` の折りたたみ UI は廃止し、ページ上部で常時表示する。

- 見出し
- 条件入力
- 検索 / リセット CTA

を一体化した「探索パネル」に変える。

### 2. 条件入力は自由入力より選択を優先する

職種・エリアは、既存定数を使った `select` ベースへ寄せる。

- 職種: [job-categories.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/constants/job-categories.ts)
- エリア: [areas.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/constants/areas.ts)

これにより「何を入れれば良いかわからない」状態を減らす。

### 3. 適用中の条件をページ上で可視化する

URL に載っている条件はチップ表示し、個別解除できるようにする。

- 職種
- エリア
- 報酬下限 / 上限
- 期間
- 並び順

折りたたみの代わりに、現在の絞り込み状態を画面上に露出させる。

### 4. 検索結果ヘッダーを探索文脈に寄せる

件数と並び順だけでなく、軽い補助文を入れて「条件を変えながら案件を探す画面」とわかる構成にする。

## 影響範囲

- [page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/projects/search/page.tsx)
- [ProjectSearchFilter.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/projects/ProjectSearchFilter.tsx)
- 必要に応じて関連 test

## 実装ステップ

1. `ProjectSearchFilter` を常設表示の探索パネルへ再構成する
2. 職種 / エリアを定数ベースの選択 UI に寄せる
3. 現在の検索条件チップと個別解除導線を追加する
4. `/projects/search` 側の見出し・件数・並び順配置を整理する
5. unit test を追加し、URL 同期とリセット動作を確認する

## リスクとロールバック

- フィルター UI を変えることで既存利用者の操作感が変わる
  - クエリパラメータは維持し、検索結果ロジックは変えない
- select 化により既存の自由入力値が再現しづらくなる可能性がある
  - 未知の値が URL にいた場合でも初期表示で壊さないように扱う

ロールバックは [ProjectSearchFilter.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/projects/ProjectSearchFilter.tsx) と [page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/projects/search/page.tsx) の差分を戻せば足りる。

## テスト計画

- `ProjectSearchFilter` の unit test
  - 初期値がフォームに反映される
  - 検索時に選択した条件を返す
  - リセットで空条件を返す
  - アクティブ条件チップから個別解除できる
- `SearchProjectCard` 既存挙動は回帰しないこと

## 未決事項

- 参考フローのような LP 風ヒーロー演出をどこまで持ち込むかは今回は最小限に留める
