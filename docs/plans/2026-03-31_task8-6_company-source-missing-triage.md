# Task 8-6: 企業 structured fields source_missing 1987件の棚卸し / 補完方針決定 Plan

**日付:** 2026-03-31
**タグ:** company, data-quality, audit, triage, migration
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-5` までで、`companies` structured fields の

- malformed current
- low-confidence row

は解消できた。

直近 audit 結果:

- `high: 1712`
- `medium: 0`
- `low: 0`
- `source_missing: 1987`

ここで残っている主要課題は、**legacy source から structured 化判断に必要な情報を十分に取れない row が 1987 件ある**こと。

これらを未整理のままにすると、

- 今後の補完方針が曖昧なままになる
- 自動補完できる row と review が必要な row が混ざる
- `source_missing` の実態が把握できず、品質改善が止まる

ため、本 task では

- `source_missing 1987` の内訳を分類し
- 補完可能性を評価し
- 次段タスクの入力になる artifact を作る

ことを目的にする。

## 非ゴール

- 1987 件の手動補完実施
- 追加 schema 変更
- public / admin UI の仕様変更
- low-confidence / malformed current の再修正
- legacy source 自体の書き換え

## 関連する既存 plan

- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
- [2026-03-31_task8-1_company-structured-address-contact-migration.md](./2026-03-31_task8-1_company-structured-address-contact-migration.md)
- [2026-03-31_task8-3_company-structured-fields-audit-normalization.md](./2026-03-31_task8-3_company-structured-fields-audit-normalization.md)
- [2026-03-31_task8-4_company-structured-fields-normalization-remediation.md](./2026-03-31_task8-4_company-structured-fields-normalization-remediation.md)
- [2026-03-31_task8-5_company-structured-fields-residual-low-confidence-cleanup.md](./2026-03-31_task8-5_company-structured-fields-residual-low-confidence-cleanup.md)

## 前提条件・制約

- truth source は `8-5` 後 audit artifact
  - `tmp/task8-5-company-structured-audit-after/summary.json`
  - `tmp/task8-5-company-structured-audit-after/low-confidence.json`
  - `tmp/task8-5-company-structured-audit-after/malformed.json`
- `source_missing` は一枚岩ではない
  - source 自体が空
  - source はあるが structured 判定に使えない
  - current row が存在しない
  などが混在する可能性がある
- 本 task は「補完の実施」ではなく「棚卸しと方針決定」

## 設計方針

### 1. `source_missing` を複数カテゴリに分解する

最低でも次の観点で分類する。

- `missing_source_fields`
  - legacy source の主要 field が空
- `missing_current_row`
  - current companies に対応 row がない
- `fallback_only_current`
  - current row はあるが structured は弱く fallback 依存
- `supplementable_from_current`
  - current の `address/contact_info` から限定的補完余地あり
- `review_required`
  - 自動補完には向かず手動 review が必要

### 2. 補完余地は「どの source から埋めるか」で見る

候補:

- legacy `prefectures / address / phoneNumber / email / representative`
- current `address / contact_info`
- current の既存 structured fields

この 3 層を比較し、

- 自動補完可能
- conservative 補完可能
- review 必須
- 放置でよい

に分ける。

### 3. 次段 task がそのまま切れる artifact を出す

出力は summary だけで終わらせず、

- category counts
- review 対象 sample
- auto-fix candidate sample
- current row missing sample

まで出す。

## 実装対象

- audit helper / reporting script
- `tmp/` 配下 artifact 出力
- 必要なら `scripts/legacy` に triage runner を追加

## 実装ステップ

1. `8-5` artifact を基準に `source_missing` row を抽出する
2. `legacy source / current structured / fallback` を比較して分類ロジックを作る
3. category counts と sample を出す triage artifact を生成する
4. 補完可能性ごとの推奨アクションを summary に書く
5. 次段 task 候補を列挙する

## テスト計画

- triage helper unit test
  - category 判定
  - sample 抽出
- summary artifact 生成確認
- `source_missing` 合計が audit summary と一致すること

## 成果物

- `source_missing` triage summary
- category counts
- sample artifact
- 次段補完 task の叩き台

## リスクとロールバック

- リスク: category が粗すぎて次段 task に使えない
  - 対策: sample 付きで出す
- リスク: 自動補完可能と判断した row が実際は曖昧
  - 対策: `conservative` と `review_required` を分ける

## 完了条件

- `source_missing 1987` の内訳が category ごとに見える
- 自動補完候補 / review 必須候補 / current row missing 候補が分かれる
- 次段 task を切るための artifact が揃う
