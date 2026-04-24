# Task 8-12: company data review runbook 整備 Plan

**日付:** 2026-03-31
**タグ:** company, runbook, review, operations, migration
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-1`〜`8-8` を通して、
company structured fields の改善はかなり進んだ。

一方で今後も、

- 新しい legacy export
- importer 再実行
- 手動補完
- coverage 再監査

が起きうるため、
**どこまでを自動修正し、どこからを review に回すか**
を運用文書として固定する必要がある。

本 task では、company data quality review の runbook を作る。

## 非ゴール

- review UI の新設
- 本番ワークフローの自動承認
- company 以外の entity への横展開

## 関連する既存 plan

- [2026-03-31_task8-3_company-structured-fields-audit-normalization.md](./2026-03-31_task8-3_company-structured-fields-audit-normalization.md)
- [2026-03-31_task8-4_company-structured-fields-normalization-remediation.md](./2026-03-31_task8-4_company-structured-fields-normalization-remediation.md)
- [2026-03-31_task8-10_company-structured-fields-audit-operationalization.md](./2026-03-31_task8-10_company-structured-fields-audit-operationalization.md)

## 前提条件・制約

- runbook は test env / handoff で使える粒度にする
- 元データを失わないことを最優先にする

## 設計方針

### 1. 自動補正と review 対象を分ける

- safe auto-fix
- conservative auto-fix
- manual review required

を field / row 単位で整理する。

### 2. 実行順を固定する

- audit
- triage
- remediation
- re-audit

の順で確認する。

### 3. handoff 可能な形にする

Naoki / Jin / Codex の誰が見ても、

- どの script を叩くか
- どの artifact を見るか
- 何を以って完了とするか

が読めるようにする。

## 実装対象

- runbook markdown
- review decision table
- script / artifact 参照表

## 実装ステップ

1. `8-3`〜`8-11` の成果物を棚卸しする
2. auto-fix / review boundary を表にする
3. 実行手順と確認手順を markdown にまとめる
4. AGENTS / TOOLS から辿れる導線が必要か判断する

## テスト計画

- runbook を読めば再監査の手順が完結すること
- 参照先 path と script 名が現行 repo と一致すること

## 完了条件

- company data quality review の標準 runbook ができる
- 手動 review の境界が言語化される
- 次回の監査 / handoff が人依存になりにくい
