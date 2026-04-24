# Task 8-8: 企業 placeholder current 2件の cleanup 方針 / 実施 Plan

**日付:** 2026-03-31
**タグ:** company, cleanup, placeholder, migration, data-quality
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-7` により、`source_missing current row 不在 1985件` は

- importer の `missing_name` スキップ
- `exclude_from_coverage_and_keep_import_skip`

で扱う方針が固まった。

一方で、`8-6` / `8-7` の artifact には、
**current companies にだけ placeholder 的に残っている 2 件**
が確認されている。

具体的には、

- `住所未設定`
- `担当: <会社名> 担当`

だけを持つ current row で、source 側に有効な structured 情報はない。

この 2 件は current DB に実体として残っているため、

- coverage 指標
- company 一覧 / 編集対象
- 将来の import / audit 結果

にノイズを残し続ける。

本 task では、この 2 件について

- archive / delete / keep

の方針を決め、必要なら cleanup を実施する。

## 非ゴール

- source_missing 1985 件全体の再処理
- importer の missing_name スキップ方針変更
- 追加 schema 変更
- placeholder company を大量整理する汎用機構の新設

## 関連する既存 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
- [2026-03-31_task8-6_company-source-missing-triage.md](./2026-03-31_task8-6_company-source-missing-triage.md)
- [2026-03-31_task8-7_company-missing-current-row-disposition.md](./2026-03-31_task8-7_company-missing-current-row-disposition.md)

## 前提条件・制約

- 対象は `8-6` artifact に出た placeholder current 2件のみ
- source 側に structured 補完材料はない
- archive / delete は、現在の参照関係と business 影響を見て決める

## 設計方針

### 1. まず参照影響を確認する

対象 2 件について、

- related users
- projects
- job_postings
- applications / purchase_orders など関連参照

が残っていないか確認する。

### 2. 参照がなければ cleanup 優先

参照が無いなら、

- archive か delete

のどちらかを選ぶ。

基本方針は、

- audit / coverage / current DB のノイズを減らす

ため、**keep しない**方向を第一候補とする。

### 3. 参照があるなら archive を優先

完全 delete が危険なら、

- visible current row としては扱わず
- archive / inactive 化

を優先する。

## 実装対象

- placeholder current 2件の参照調査
- cleanup decision artifact
- 必要なら test DB での archive / delete 実施

## 実装ステップ

1. `8-7` artifact の placeholder 2件を対象 ID として固定する
2. test DB で関連参照を確認する
3. keep / archive / delete を比較して推奨案を決める
4. 安全なら cleanup を実施する
5. audit / triage 上の残ノイズが消えることを確認する

## テスト計画

- 参照有無の確認
- cleanup 後の company existence check
- 必要なら triage rerun

## 成果物

- placeholder 2件の参照確認結果
- cleanup decision
- 実施した場合は before / after 確認結果

## リスクとロールバック

- リスク: 参照がある row を消してしまう
  - 対策: 先に参照調査、危険なら archive 止まり
- リスク: current DB のノイズ除去のために過剰な cleanup をしてしまう
  - 対策: 対象は 2 件に限定する

## 完了条件

- placeholder current 2件の扱いが決まる
- 実施した場合、cleanup 後の状態が確認できる
- 次回 audit / triage に残ノイズを持ち越さない
