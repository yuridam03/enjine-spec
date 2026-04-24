### 60. legacy media を owned storage へ移行
- **背景/目的**:
  - `43-8` で legacy media URL の大半が reachable だと分かったが、`558` refs は legacy GCS 上の copy candidate のまま。
  - 本番 cutover では外部 legacy storage 依存を減らし、owned storage へ寄せたい。
- **非ゴール**:
  - すべての外部 website / social URL を自前保有すること
  - この task だけで旧 GCS を停止すること
- **関連する過去plan**:
  - [2026-03-25_task43-8_media-url-migration.md](./2026-03-25_task43-8_media-url-migration.md)
  - [2026-03-25_task43-9_migration-reconciliation.md](./2026-03-25_task43-9_migration-reconciliation.md)
- **前提条件・制約**:
  - reachable legacy media の実体コピーには帯域・容量・Storage path 設計が必要。
  - current app は company/job media を URL string で参照している。
- **設計方針**:
  - `copy` 判定済み legacy media だけを manifest 化する。
  - owned storage path を company/job 単位で deterministic に生成する。
  - copy 後に current table の URL を差し替え、old URL manifest を残す。
- **影響範囲**:
  - `scripts/legacy/` の media copy / rewrite script
  - Supabase Storage もしくは採用先 storage
  - `companies.logo_url`, `photo_urls`, 将来的には `job_postings.image_urls`
- **実装ステップ**:
  1. `43-8` の `copy` refs から copy manifest を生成する。
  2. owned storage path ルールを決める。
  3. binary copy script を実装する。
  4. current table rewrite script を apply する。
  5. old vs new URL manifest を保存し、spot check する。
- **リスクとロールバック**:
  - リスク: copy 途中で partial state が出る。
    - 対策: manifest / checksum / rerun-safe path を採用する。
  - ロールバック: old URL manifest を残し、rewrite を逆適用できるようにする。
- **テスト計画**:
  - copy manifest 件数と copied object 件数が一致すること
  - representative company media が new URL で表示できること
  - broken URL が減少すること
- **未決事項**:
  - owned storage を Supabase Storage に寄せるか
  - jobs media を task58 と同時にやるか分離するか
