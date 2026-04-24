# Task 8-13: company structured audit suite の acpctl 化 Plan

**日付:** 2026-03-31
**タグ:** company, audit, acpctl, operations, migration
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

`8-9`〜`8-12` で、

- coverage baseline
- aggregate audit suite
- importer guardrails
- runbook

は揃った。

一方で、現状の入口はまだ個別 script で、

- `node scripts/legacy/audit_company_structured_fields.mjs ...`
- `node scripts/legacy/run_company_structured_audit_suite.mjs ...`

を直接叩く必要がある。

本 task では、company structured audit の標準入口を
**`scripts/acp/acpctl`**
へ寄せて、運用手順を 1 コマンド系に揃える。

## 非ゴール

- audit ロジック自体の再設計
- company 以外の entity への横展開
- cron / 自動実行化

## 関連する既存 plan

- [2026-03-31_task8-9_company-structured-fields-coverage-baseline.md](./2026-03-31_task8-9_company-structured-fields-coverage-baseline.md)
- [2026-03-31_task8-10_company-structured-fields-audit-operationalization.md](./2026-03-31_task8-10_company-structured-fields-audit-operationalization.md)
- [2026-03-31_task8-11_legacy-importer-coverage-guardrails.md](./2026-03-31_task8-11_legacy-importer-coverage-guardrails.md)
- [2026-03-31_task8-12_company-data-review-runbook.md](./2026-03-31_task8-12_company-data-review-runbook.md)

## 前提条件・制約

- 既存 script は reusable なまま残す
- `acpctl` は薄い入口として追加し、business logic は script 側に置く
- test env / local の両方で使える引数設計にする

## 仕様方針

### 1. `acpctl company-audit ...` を追加する

- help
- coverage
- suite

の 3 入口をまず用意する。

### 2. 既存 script の引数をそのまま活かす

- `--env-file`
- `--source-dir`
- `--out-dir`
- `--no-db`

などの実用引数は passthrough できるようにする。

### 3. runbook と入口を一致させる

`TOOLS.md` と runbook が
`acpctl` ベースの手順に読めるように揃える。

## 実装対象

- `scripts/acp/acpctl` subcommand
- 実行 wrapper
- help text
- `TOOLS.md` / runbook 更新

## 実装ステップ

1. `acpctl` の既存パターンを確認する
2. company structured audit 用 subcommand を追加する
3. coverage / suite の wrapper を実装する
4. help と docs を更新する
5. local / test env 向けの dry-run を確認する

## テスト計画

- `scripts/acp/acpctl ... --help`
- `scripts/acp/acpctl ... coverage ...`
- `scripts/acp/acpctl ... suite ...`
- 既存 script と同じ artifact が出ること

## 受け入れ条件

- company structured audit の入口が `acpctl` で統一される
- runbook と `acpctl help` の内容が一致する
- 手元運用で script 直叩き前提が薄まる
