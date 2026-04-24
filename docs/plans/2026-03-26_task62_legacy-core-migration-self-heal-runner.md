### 62. legacy core migration self-heal runner
- **背景/目的**:
  - legacy import では、今回の `specialties` 汚染のように source data に既知の壊れ方が混じる。
  - 本番移行時に都度手修正するのでは遅く、known issue はその場で検出・修復・再開できる runner が必要。
- **非ゴール**:
  - 未知の壊れ方を自動で無理に修復すること
  - `jobs`, `users`, `media` の全 importer を一気に共通 runner 化すること
- **関連する過去plan**:
  - [2026-03-26_task43-6_core-migration-hardening.md](./2026-03-26_task43-6_core-migration-hardening.md)
  - [2026-03-26_task43-9_migration-reconciliation.md](./2026-03-26_task43-9_migration-reconciliation.md)
- **前提条件・制約**:
  - known issue は code 化された fix strategy を持つものだけ自動修復する。
  - unknown issue は停止し、sample を出して人間判断へ渡す。
- **設計方針**:
  - source bundle に対して `known issue registry` を走らせる。
  - fixable issue は source bundle を修復してから transform に渡す。
  - transform 後にも contamination check を行い、残っていれば apply 前に abort する。
  - `validate` と `import` の両方が同じ registry を使う。
- **影響範囲**:
  - `scripts/legacy/import_legacy_export.mjs`
  - `scripts/legacy/validate_core_migration.mjs`
  - `scripts/legacy/` の issue registry / tests
- **実装ステップ**:
  1. known issue registry の interface を定義する。
  2. `encoded_company_specialties` を最初の fixer として実装する。
  3. importer に `detect -> fix -> revalidate -> apply/abort` の流れを追加する。
  4. validator に issue summary を追加する。
  5. regression test と dry-run を整備する。
- **リスクとロールバック**:
  - リスク: auto-fix が source semantics を壊す。
    - 対策: known issue は narrow scope で field 単位に限定し、未解決は停止する。
  - ロールバック: `--auto-fix-known` を false にして従来どおり dry-run 専用に戻せる構成にする。
- **テスト計画**:
  - fixer ありで transformed contamination が消えること
  - fixer なしなら remaining issue として報告されること
  - importer dry-run summary に fix report が出ること
- **未決事項**:
  - `jobs` / `users` / `media` まで同じ registry へ広げるタイミング
