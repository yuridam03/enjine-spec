# Task 8-11: legacy importer の coverage 汚染防止ガード強化 Plan

**日付:** 2026-03-31
**タグ:** company, importer, guardrail, migration, coverage
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-5`〜`8-8` で low-confidence / placeholder current は解消したが、
将来 importer や remediation を再実行した際に

- placeholder 的 current row
- malformed structured value
- source blank なのに current だけ残る row

が再混入すると、coverage 指標が再び汚染される。

本 task では、legacy importer と cleanup script に
**metrics 汚染を再発させない guardrail**
を入れる。

## 非ゴール

- legacy source 自体の修正
- 手動 review の完全自動化
- coverage 母数定義の変更

## 関連する既存 plan

- [2026-03-31_task8-4_company-structured-fields-normalization-remediation.md](./2026-03-31_task8-4_company-structured-fields-normalization-remediation.md)
- [2026-03-31_task8-5_company-structured-fields-residual-low-confidence-cleanup.md](./2026-03-31_task8-5_company-structured-fields-residual-low-confidence-cleanup.md)
- [2026-03-31_task8-7_company-missing-current-row-disposition.md](./2026-03-31_task8-7_company-missing-current-row-disposition.md)
- [2026-03-31_task8-8_company-placeholder-current-cleanup.md](./2026-03-31_task8-8_company-placeholder-current-cleanup.md)

## 前提条件・制約

- importer は「なるべく欠落なく移行する」役割を持つ
- ただし current coverage を壊す placeholder row を増やしてはならない

## 設計方針

### 1. skip reason を明示化する

- `missing_name`
- `source_blank`
- `placeholder_only`

など、current row を作らない理由を集計可能にする。

### 2. malformed structured を current に入れない

既に `8-5` で入れたルールを guardrail として固定し、
回帰テストで守る。

### 3. cleanup 前提の row を作らない

あとで cleanup する前提ではなく、
最初から current row を作らない方針に寄せる。

## 実装対象

- importer skip summary
- guardrail helper / tests
- malformed / placeholder regression test

## 実装ステップ

1. importer の skip / create 分岐を棚卸しする
2. skip reason 集計を追加する
3. placeholder current 再発ケースの test を追加する
4. audit 指標と矛盾しないことを確認する

## テスト計画

- missing_name row が current を作らないこと
- malformed raw が structured field に入らないこと
- skip summary に理由別件数が出ること

## 完了条件

- importer 再実行で placeholder current が再発しにくい
- coverage 汚染の再発防止策がコードと test で固定される
