# Task 8-10: company structured fields audit artifact の定常化 Plan

**日付:** 2026-03-31
**タグ:** company, audit, operations, artifact, migration
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-3`〜`8-8` で、

- structured fields audit
- low-confidence cleanup
- source-missing triage
- placeholder cleanup

の script と artifact は揃った。

一方で、現状は
**どの順で何を実行し、どの artifact を正として見るか**
が人依存になっている。

本 task では、

- audit 実行順
- 出力先
- summary の最終形
- 共有用 run sequence

を固定し、再実行可能な運用手順にする。

## 非ゴール

- 新しいデータ修正ロジックの追加
- importer の business rule 変更
- 本番自動実行

## 関連する既存 plan

- [2026-03-31_task8-3_company-structured-fields-audit-normalization.md](./2026-03-31_task8-3_company-structured-fields-audit-normalization.md)
- [2026-03-31_task8-6_company-source-missing-triage.md](./2026-03-31_task8-6_company-source-missing-triage.md)
- [2026-03-31_task8-7_company-missing-current-row-disposition.md](./2026-03-31_task8-7_company-missing-current-row-disposition.md)
- [2026-03-31_task8-8_company-placeholder-current-cleanup.md](./2026-03-31_task8-8_company-placeholder-current-cleanup.md)

## 前提条件・制約

- artifact は repo 外サービスに依存せず、手元 / test env で再現可能にする
- source export が存在しない状態でも no-db / current-only 相当の確認導線を残す

## 設計方針

### 1. 実行順を固定する

最低限の標準順を

1. coverage audit
2. source-missing triage
3. disposition / cleanup checks

で固定する。

### 2. 出力規約を固定する

- `tmp/task8-*`
- `summary.json`
- `*.sample.json`

を基本形として揃える。

### 3. 共有用 aggregate summary を用意する

複数 artifact を開かなくても、
現状が読めるまとめ JSON / markdown を出せるようにする。

## 実装対象

- audit orchestration script
- aggregate summary artifact
- 実行 runbook

## 実装ステップ

1. `8-3`〜`8-8` の script 入出力を棚卸しする
2. 一括実行 wrapper を追加する
3. aggregate summary を生成する
4. runbook / docs に使用順を記載する

## テスト計画

- dry-run で aggregate summary が生成されること
- missing artifact がある場合も失敗理由が読めること

## 完了条件

- `company structured fields` 監査の標準手順が 1 本にまとまる
- summary を 1 ファイル見れば現状把握できる
- 再実行のたびに読み方がぶれない
