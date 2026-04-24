# Task 67-2: full Firestore export clean rehearsal cutover Plan

- **背景/目的**:
  - `67-1` で `companies` structured fields を含む core importer の再投入検証と deterministic skip 理由の確認は完了した。
  - ただし、test env 上の既存 imported data を前提にした再投入であり、「clean / rehearsal env を初期化したうえで one-shot importer 全工程が最後まで通る」こと自体はまだ閉じていない。
  - 本 task では、full Firestore export を入力に clean / rehearsal env を使った end-to-end cutover rehearsal を実施し、`core -> jobs -> archive -> media -> reconciliation` の全工程が期待どおり完走することを確認する。
- **非ゴール**:
  - production cutover をこの task 内で実施すること
  - importer の新規設計をやり直すこと
  - test env 向け UI 文言や visual polish の調整
- **関連する過去 plan**:
  - [2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md](./2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md)
  - [2026-03-31_task67-1_full-firestore-reimport-structured-fields-rehearsal.md](./2026-03-31_task67-1_full-firestore-reimport-structured-fields-rehearsal.md)
  - [2026-03-31_task8-13_company-structured-audit-suite-acpctl.md](./2026-03-31_task8-13_company-structured-audit-suite-acpctl.md)
- **前提条件・制約**:
  - rehearsal は production とは分離した clean / replayable な環境で行う。
  - source dir は `tmp/legacy-export-full` を正とし、input snapshot を固定する。
  - importer の skip / defer は仕様であり、source 総数と current 総数の単純一致は合格条件にしない。
  - `legacy users` 非移行、`missing_name` skip、media historical exception などの既知仕様は維持する。
- **設計方針**:
  - 実行対象は `core -> jobs -> archive -> media -> reconciliation -> company audit suite` の順に固定する。
  - clean rehearsal 実行前に対象 env の reset / seed 手順を明文化し、実行後は artifact による before / after 比較を残す。
  - `67-1` で整えた `structured fields` 品質を回帰させないことを必須条件に含める。
  - 失敗時は「どの段で止まったか」「再実行で回復可能か」をそのまま本番手順へ持ち込める粒度で記録する。
- **影響範囲**:
  - `scripts/legacy/bulk_import_cutover_rehearsal.mjs`
  - `scripts/legacy/rehearse_full_firestore_reimport_structured_fields.mjs`
  - `scripts/acp/acpctl company-audit ...`
  - rehearsal env の DB / storage / archive / media artifact
- **実装ステップ**:
  1. clean / rehearsal env の reset 条件と rollback 導線を確定する。
  2. full Firestore export を入力に dry-run summary を採取し、baseline artifact を保存する。
  3. clean env に対して `core / jobs / archive / media` の full apply を実行する。
  4. 実行後に `company-audit suite` と reconciliation を回し、structured fields / imported subset / route smoke を確認する。
  5. skip / defer / historical exception の件数差分を整理し、想定差分か regression かを分類する。
  6. go / no-go と residual issue list を残し、本番 cutover task に handoff できる artifact をまとめる。
- **リスクとロールバック**:
  - リスク: clean env が不十分で previous imported rows が残り、件数評価がぶれる。
    - 対策: reset 手順を固定し、imported subset marker と deterministic id で post-check する。
  - リスク: media / archive apply が長時間化し、one-shot 手順の再現性確認が曖昧になる。
    - 対策: 各段の summary と duration を保存し、失敗地点を再開可能な単位で切り出す。
  - ロールバック: rehearsal env を再 reset し、同じ snapshot / command で rerun できる状態を保つ。
- **テスト計画**:
  - clean env 前提の dry-run / apply summary を保存
  - `company-audit suite` の after artifact を保存
  - representative public / admin route の smoke verify
  - deterministic skip diff と reconciliation memo を保存
- **受け入れ条件**:
  - clean / rehearsal env で one-shot importer 全工程が最後まで通ること
  - `companies` structured fields が import 時点で populated され、`67-1` と同等の coverage を維持すること
  - skip / defer / historical exception が deterministic に説明できること
  - before / after artifact と go / no-go メモが揃うこと
