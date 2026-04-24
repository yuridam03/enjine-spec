### 67. Firestore→Supabase一撃インポーター完全版
- **背景/目的**:
  - `58`〜`62` で current / archive / media / self-heal の各 importer は揃ったが、test env を空に近い状態から end-to-end で全量クリーン再投入し、照合まで完了した「最終リハーサル」はまだしていない。
  - `63`〜`66` の UI 不具合のうち、データ起因のものは root cause を importer 側で先に収束させた方が切り分けが速い。
  - 本 task は「新規 importer をゼロから作る」ではなく、既存 importer 群をまとめて運用できる完全版の実行フローを確立し、test env で全量再投入・照合を通すことを目的とする。
- **非ゴール**:
  - UI 崩れや JSON-LD 生表示をこの task 内で全面解消すること
  - legacy source に存在しないデータを current schema へ創作的に補完すること
  - production cutover をこの task 単体で完了させること
- **関連する過去plan**:
  - [2026-03-26_task58_legacy-jobs-job-postings-migration.md](./2026-03-26_task58_legacy-jobs-job-postings-migration.md)
  - [2026-03-26_task59_legacy-users-auth-normalization.md](./2026-03-26_task59_legacy-users-auth-normalization.md)
  - [2026-03-26_task60_legacy-media-owned-storage-migration.md](./2026-03-26_task60_legacy-media-owned-storage-migration.md)
  - [2026-03-26_task61_incompatible-legacy-media-rescue.md](./2026-03-26_task61_incompatible-legacy-media-rescue.md)
  - [2026-03-26_task62_legacy-core-migration-self-heal-runner.md](./2026-03-26_task62_legacy-core-migration-self-heal-runner.md)
  - [2026-03-25_task43-9_migration-reconciliation.md](./2026-03-25_task43-9_migration-reconciliation.md)
- **前提条件・制約**:
  - 既存 importer は deterministic id / upsert / archive link / known issue self-heal 前提で構成する。
  - `59` の legacy root `users` は current auth profile source ではない、という no-op 判定を維持する。
  - media の例外 `2` 件 (`docx`, `mp4`) は current `logo_url` に無理に取り込まず、historical exception として扱う。
  - 全量投入は test env で実施し、dry-run と apply の両方を残す。
- **設計方針**:
  - importer 完全版は「単一巨大スクリプト」ではなく、既存の core / jobs / archive / media / self-heal を orchestration する runner としてまとめる。
  - 実行順は `core -> jobs -> archive verify -> media verify -> reconciliation` とし、各段で abort 条件を持たせる。
  - known issue は self-heal registry で自動修復し、unknown issue は dry-run で停止・報告する。
  - UI 側の P0/P1 は、本 task 後に residual issue のみを `63`〜`66` に閉じ込める。
- **影響範囲**:
  - `scripts/legacy/` の orchestration runner
  - `companies`, `projects`, `job_postings`, `legacy_entities`, storage object manifest
  - test env DB / storage
  - reconciliation report と operational runbook
- **実装ステップ**:
  1. 既存 importer 群の入出力と source dir 前提を固定し、bulk runner の実行順を定義する。
  2. dry-run モードで `core / jobs / archive / media` の summary を一括取得し、abort 条件を明文化する。
  3. test env に対して全量 apply を実行し、件数・skip・known issue 修復数を保存する。
  4. post-run reconciliation を更新し、current / archive / media / public route の整合を確認する。
  5. `63`〜`66` へ渡す residual issue list を作り、データ起因と純UI起因を分離する。
- **リスクとロールバック**:
  - リスク: 既存 test env の手動データと混ざって件数評価がぶれる。
    - 対策: legacy imported rows は deterministic id / legacy marker で識別し、集計は imported subset を基準にする。
  - リスク: media / archive の再実行で既存 object や link を壊す。
    - 対策: upsert / idempotent manifest / keep-on-exception を維持する。
  - ロールバック: legacy imported subset を id prefix / referral code / archive import id / manifest 単位で差し戻せる状態を保つ。
- **テスト計画**:
  - bulk runner dry-run が全 summary を返し、abort 条件が明示されること
  - bulk apply 後に known long-hex contamination scan が `companies / projects / job_postings / users` で `0` であること
  - representative public routes と imported detail routes が `200` であること
  - reconciliation report が current test env の実数と一致すること
- **未決事項**:
  - bulk runner を `acpctl` サブコマンドに含めるか
  - test env の手動検証データを runner 前に purge するか、そのまま imported subset 集計で扱うか
