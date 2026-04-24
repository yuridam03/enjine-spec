### 58. legacy jobs を job_postings へ移行
- **背景/目的**:
  - `43-9` 時点で legacy `jobs` は archive 保全のみで、current `job_postings` へは未移行。
  - 本番移行では求人データも current schema 上で検索・公開・管理できる状態にする必要がある。
- **非ゴール**:
  - この task 内で求人UIの全面改修まで行うこと
  - legacy `projects/collaborators` と `jobs` の概念統合を同時にやること
- **関連する過去plan**:
  - [2026-03-25_task43-5_legacy-kind-inventory.md](./2026-03-25_task43-5_legacy-kind-inventory.md)
  - [2026-03-25_task43-7_legacy-archive-tables.md](./2026-03-25_task43-7_legacy-archive-tables.md)
  - [2026-03-25_task43-9_migration-reconciliation.md](./2026-03-25_task43-9_migration-reconciliation.md)
- **前提条件・制約**:
  - legacy `jobs` の field shape は current `job_postings` と一致しない。
  - current 側には会社・カテゴリ・画像・公開状態などの整合条件がある。
- **設計方針**:
  - まず legacy `jobs` の field mapping を固定する。
  - `job_postings` へ deterministic id で upsert できる importer を作る。
  - current 公開導線で必要な最小 field を優先し、不足情報は archive link で補完する。
- **影響範囲**:
  - `scripts/legacy/` の jobs importer
  - `job_postings` テーブル
  - 求人一覧 / 詳細 / 管理画面
- **実装ステップ**:
  1. legacy `jobs` の representative sample と field inventory を作る。
  2. current `job_postings` への mapping を定義する。
  3. import script を作り、dry-run / apply / validation を実装する。
  4. 公開済み求人の一覧 / 詳細 route を spot check する。
  5. reconciliation report に jobs 行を追加する。
- **リスクとロールバック**:
  - リスク: 会社紐付け不整合で orphan job が出る。
    - 対策: 会社未解決 job を skip/report に分離する。
  - ロールバック: deterministic id upsert 前提で current `job_postings` の legacy import 分のみ差し戻せるようにする。
- **テスト計画**:
  - import 件数と skip 件数が説明可能であること
  - representative job detail が current route で表示できること
  - 会社紐付けが current `companies` に解決していること
- **未決事項**:
  - legacy job media をこの task に含めるか、media task に残すか

