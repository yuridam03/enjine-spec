# Task 8-7: 企業 source_missing current row 不在 1985件の扱い整理 Plan

**日付:** 2026-03-31
**タグ:** company, migration, triage, disposition, data-quality
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-6` により、`companies` structured fields の `source_missing 1987` は次のように分類できた。

- `source_blank_missing_current_row: 1985`
- `source_blank_current_placeholder_only: 2`
- `review_required_current: 0`

つまり、残件の本体は
**legacy source 側に structured 判断材料がなく、current companies にも row が存在しない 1985 件**
である。

この状態を放置すると、

- 「current DB に存在しない会社」をどう扱うかが曖昧なままになる
- re-import で resurrect すべき対象か、捨ててよい対象かが不明
- company coverage 指標の解釈がぶれる

ため、本 task では

- `missing current row 1985` の扱い方針を決め
- 実行対象があるなら次段 task に切れるよう整理する

ことを目的にする。

## 非ゴール

- 1985 件の一括 re-import 実行
- placeholder company の即時追加
- source missing row の手動データ補完
- UI / API の仕様変更
- legacy source 自体の修正

## 関連する既存 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
- [2026-03-31_task8-1_company-structured-address-contact-migration.md](./2026-03-31_task8-1_company-structured-address-contact-migration.md)
- [2026-03-31_task8-6_company-source-missing-triage.md](./2026-03-31_task8-6_company-source-missing-triage.md)

## 前提条件・制約

- `8-6` artifact を truth source とする
  - `tmp/task8-6-company-source-missing-triage/summary.json`
  - `tmp/task8-6-company-source-missing-triage/current-missing.sample.json`
- `1985` 件は current row がないだけで、必ずしも business 上 resurrect すべきとは限らない
- ここで必要なのは「追加実装」より先に「扱い方針の決定」

## 設計方針

### 1. missing current row は用途別に評価する

少なくとも次の観点で見る。

- 現在のプロダクトで company row が無いことが実害になるか
- legacy importer の仕様上、欠落ではなく意図的スキップではないか
- placeholder company を作るとノイズが増えるだけではないか
- coverage 指標上は「対象外」とみなす方が自然ではないか

### 2. 取りうる選択肢を明示比較する

候補:

1. **何もしない**
   - current row 不在を許容し、coverage 対象外にする
2. **re-import 対象化**
   - 最低限の placeholder company を resurrect する
3. **除外リスト化**
   - 1985 件を importer / audit の対象外として固定する

この 3 案を比較し、推奨案を決める。

### 3. 推奨案に応じて次段 task を切れる形にする

- re-import を選ぶなら import task
- 除外を選ぶなら audit/import exclusion task
- 放置を選ぶなら docs / metric definition task

まで落とす。

## 実装対象

- `8-6` artifact に対する追加分析
- decision memo / summary artifact
- 必要なら exclusion candidate 一覧

## 実装ステップ

1. `8-6` の current-missing sample を見て missing row の性質を確認する
2. importer の company skip 条件と照らして、欠落理由を整理する
3. `do nothing / re-import / exclude` の 3 案を比較する
4. 推奨案を summary に書く
5. 次段 task 候補を列挙する

## テスト計画

- この task は analysis / artifact 中心のため unit test は必須ではない
- 代わりに sample / counts / 推奨案が artifact として出ていることを完了条件にする

## 成果物

- missing current row 1985 件の扱い方針 summary
- option comparison
- 推奨案
- 次段 task 候補

## リスクとロールバック

- リスク: resurrect すべきでない row を re-import 対象にしてしまう
  - 対策: 先に business 意味を確認し、仕様上の正当性を整理する
- リスク: 「除外」で片付けて後で必要になる
  - 対策: exclusion は sample / rationale を残して決める

## 完了条件

- missing current row `1985` の扱い方針が明文化されている
- `do nothing / re-import / exclude` の比較がある
- 次段実装 task を切るための判断材料が揃っている
