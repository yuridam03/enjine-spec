### 43-6. core migration 拡張
- **背景/目的**:
  - `43-4` の import は test env で画面確認を通すための最小 ETL であり、`users` は placeholder admin 生成に寄せている。
  - 本番移行では `companies/users/projects` を current schema で長期運用できる品質まで引き上げる必要がある。
  - current schema へ移す核心データの mapping/validation/idempotency を本番品質にする。
- **非ゴール**:
  - legacy 全データの一括完全移植
  - media 実体の移行
  - chat/notification 履歴の完全再現
- **関連する過去plan**:
  - [2026-03-25_task43-4_legacy-export-seed-import.md](./2026-03-25_task43-4_legacy-export-seed-import.md)
  - [2026-03-25_task43-5_legacy-kind-inventory.md](./2026-03-25_task43-5_legacy-kind-inventory.md)
- **前提条件・制約**:
  - current schema の公開画面は `companies.status=active` と `projects.status=published` を前提に動く。
  - `users` は auth provider 設計と絡むため、legacy user の生移植は避け、identity linking を別段で扱う。
  - 再実行前提なので deterministic ID と upsert を維持する。
- **設計方針**:
  - `companies`, `users`, `projects` の mapping を仕様化し、欠損/重複/衝突ルールを固定する。
  - 旧 `collaborators` -> current `projects` の変換を正式化する。
  - `users` は「auth 用 current user」と「legacy 代表者 placeholder」の線引きを明確にする。
- **影響範囲**:
  - `scripts/legacy/import_legacy_export.mjs` の本番品質化
  - current schema に対する validation 補助 script
  - `docs/reference/` の mapping 表
- **実装ステップ**:
  1. `companies` の mapping ルールを field 単位で確定する。
  2. `users` の import 方針を `placeholder admin` / `real auth user` に分けて明文化する。
  3. `projects` の status/date/location/category 変換を formalize する。
  4. duplicate email / phone / provider 衝突の解消ルールを固定する。
  5. dry-run summary と apply 後検証を script 化する。
- **リスクとロールバック**:
  - リスク: 旧 `users` の扱いが current auth と衝突する。
    - 対策: auth provider 連携は別テーブル/別 task に分離する。
  - リスク: `projects` の公開状態を誤変換して UI が崩れる。
    - 対策: legacy status -> current status の対応表を docs と tests に固定する。
  - ロールバック: deterministic upsert を維持し、対象テーブルを限定して戻せるようにする。
- **テスト計画**:
  - dry-run summary が安定すること
  - local / test env の apply が両方通ること
  - 公開 `companies` / `projects` 画面に件数とサンプルデータが出ること
  - placeholder user で会社ページや project relation が壊れないこと
- **未決事項**:
  - auth provider を持たない imported user をどこまで許容するか
  - `job_postings` を core 側に含めるか

