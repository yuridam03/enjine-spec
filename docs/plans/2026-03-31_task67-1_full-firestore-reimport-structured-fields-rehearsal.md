# Task 67-1: full Firestore export 再投入リハーサル（structured fields 検証） Plan

- **背景/目的**:
  - `67` で full Firestore export を使った bulk import rehearsal 自体は一度通した。
  - ただしその後 `8-1`〜`8-13` で `companies` structured fields、normalization、guardrail、coverage baseline が追加されており、updated importer での end-to-end 再証明はまだしていない。
  - full Firestore export から clean / rehearsal env へ再投入し、structured fields が import 時点で埋まること、skip 理由が deterministic であること、before / after の artifact が再現可能であることを確認する。
- **非ゴール**:
  - production cutover をこの task で実施すること
  - legacy source に存在しない company 情報を創作的に補完すること
  - UI 文言や visual polish の修正
- **関連する過去 plan**:
  - [2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md](./2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md)
  - [2026-03-31_task8-1_company-structured-address-contact-migration.md](./2026-03-31_task8-1_company-structured-address-contact-migration.md)
  - [2026-03-31_task8-10_company-structured-fields-audit-operationalization.md](./2026-03-31_task8-10_company-structured-fields-audit-operationalization.md)
  - [2026-03-31_task8-11_legacy-importer-coverage-guardrails.md](./2026-03-31_task8-11_legacy-importer-coverage-guardrails.md)
  - [2026-03-31_task8-13_company-structured-audit-suite-acpctl.md](./2026-03-31_task8-13_company-structured-audit-suite-acpctl.md)
- **前提条件・制約**:
  - 実行対象は test / rehearsal env に限定する。
  - source dir は `tmp/legacy-export-full` を正とし、必要に応じて snapshot を固定する。
  - importer の skip / defer は仕様であり、単純に source 総数と current 総数が一致することを合格条件にしない。
- **設計方針**:
  - 実行順は `core -> jobs -> archive verify -> media verify -> company audit suite` を維持する。
  - bulk apply 前後の summary artifact を保存し、`missing_name` などの skip 理由が deterministic であることを diff で確認する。
  - structured fields の確認は `scripts/acp/acpctl company-audit coverage|suite` を使い、再投入後に `effectiveCoveragePopulation` と confidence 分布を記録する。
- **影響範囲**:
  - `scripts/legacy/import_legacy_export.mjs`
  - `scripts/legacy/*` bulk orchestration runner
  - `scripts/acp/acpctl company-audit ...`
  - test / rehearsal env の DB と artifact 出力
- **実装ステップ**:
  1. clean / rehearsal env の前提と rollback 導線を確定する。
  2. full Firestore export を入力に dry-run を実行し、current の apply summary と比較可能な baseline artifact を残す。
  3. bulk apply を実行し、`companies/projects/job_postings` の imported / skipped / deferred 件数を保存する。
  4. apply 後に `scripts/acp/acpctl company-audit coverage` と `suite` を実行し、structured fields の埋まり方を確認する。
  5. `missing_name` などの skip 理由が baseline と一致するか、deterministic diff を作る。
  6. representative route と data reconciliation を確認し、go/no-go メモを残す。
- **リスクとロールバック**:
  - リスク: rehearsal env の既存手動データと混ざって件数評価がぶれる。
    - 対策: imported subset marker / deterministic id 基準で評価する。
  - リスク: updated importer で skip 理由が増減し、想定外の取り込み漏れが出る。
    - 対策: before / after artifact を残し、差分が出たカテゴリだけ sample を確認する。
  - ロールバック: rehearsal env を再 seed するか、previous summary artifact を基準にやり直す。
- **テスト計画**:
  - dry-run / apply の summary artifact を保存
  - `company-audit coverage` / `suite` の artifact を保存
  - representative public / admin route の smoke verify
  - `npx tsc --noEmit` と importer script の自動テストを実行
- **受け入れ条件**:
  - full Firestore export から clean / rehearsal env へ再投入できること
  - structured fields が import 時点で populated され、post-remediation 前提ではなく importer 単体でも品質を担保できること
  - `missing_name` などの skip 理由が deterministic に説明できること
  - before / after の summary artifact と reconciliation メモが残ること
