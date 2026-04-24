# Task 8-9: company structured fields coverage 母数定義の固定 Plan

**日付:** 2026-03-31
**タグ:** company, audit, coverage, metrics, migration
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-6`〜`8-8` により、`source_missing 1987` は

- 全件 `source_blank`
- 全件 `missing_current_row`
- placeholder current 2件も cleanup 済み

であることが確定した。

この 1987 件は structured fields の品質改善対象ではなく、
**coverage 母数に含めると指標だけが悪化するノイズ**
になっている。

本 task では、

- raw source universe
- effective coverage population
- excluded population

を明示的に定義し、audit / summary / docs の読み方を固定する。

## 非ゴール

- source_blank 1987件の再 import
- importer の `missing_name` スキップ方針変更
- schema 変更
- 個別 row のデータ修正

## 関連する既存 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
- [2026-03-31_task8-6_company-source-missing-triage.md](./2026-03-31_task8-6_company-source-missing-triage.md)
- [2026-03-31_task8-7_company-missing-current-row-disposition.md](./2026-03-31_task8-7_company-missing-current-row-disposition.md)
- [2026-03-31_task8-8_company-placeholder-current-cleanup.md](./2026-03-31_task8-8_company-placeholder-current-cleanup.md)

## 前提条件・制約

- `source_blank_missing_current_row 1987` は current coverage の改善対象ではない
- coverage は「current に対して何件 structured 化できたか」を示す指標であり、source 不在行の存在証明ではない

## 設計方針

### 1. raw / effective / excluded を分ける

- `raw_source_total`
- `excluded_from_effective_coverage`
- `effective_coverage_population`

を summary に並記する。

### 2. exclusion reason を artifact に残す

除外件数は 1 値ではなく、

- `source_blank_missing_current_row`
- 将来追加される exclusion category

ごとに保持する。

### 3. coverage 率は effective population ベースを正とする

画面・docs・口頭共有では
**effective coverage**
を正として扱う。

## 実装対象

- audit summary schema の更新
- coverage denominator helper
- docs / artifact 表現の統一

## 実装ステップ

1. 既存 audit / triage helper が出している counts を棚卸しする
2. exclusion category を集約する helper を追加する
3. summary に raw / excluded / effective を追加する
4. `8-3`〜`8-8` の artifact と整合することを確認する

## テスト計画

- exclusion 0件 / 1 category / 複数 category の単体テスト
- existing summary と互換的に読めることの確認

## 完了条件

- coverage 母数の定義が artifact 上で一意に読める
- `source_blank_missing_current_row 1987` を別枠表示できる
- 今後の coverage 共有で母数の誤読が起きにくい状態になる
