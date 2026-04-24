### 43-7. legacy archive table 作成 + 全件保全
- **背景/目的**:
  - 本番では「今すぐ current schema で使うデータ」だけでなく、後から参照・再変換したい legacy データも失わず保持する必要がある。
  - legacy 全 kind を current schema へ直に押し込むのは危険なので、archive 層を先に作る。
  - raw export を repo に持たず、Supabase 側に searchable な archive を整備する。
- **非ゴール**:
  - archive データを全て UI 表示すること
  - archive をそのまま current schema と同じ UX で編集可能にすること
- **関連する過去plan**:
  - [2026-03-25_task43-5_legacy-kind-inventory.md](./2026-03-25_task43-5_legacy-kind-inventory.md)
  - [2026-03-25_task43-6_core-migration-hardening.md](./2026-03-25_task43-6_core-migration-hardening.md)
- **前提条件・制約**:
  - raw export は binary shard のままで扱いづらいため、archive には decoded JSON payload を入れる。
  - current entity と紐づいた legacy row は traceability を持たせる。
  - archive は read-mostly を前提にする。
- **設計方針**:
  - `legacy_entities` のような汎用 table を作り、kind/id/payload/current link を保持する。
  - 必要なら `legacy_media_refs` のような media 参照テーブルを分ける。
  - archive import は kind ごとに chunked upsert し、再実行可能にする。
- **影響範囲**:
  - Supabase migration（新規）
  - `scripts/legacy/` の archive importer
  - admin/debug 用の参照 query
- **実装ステップ**:
  1. archive table schema を設計する。
  2. legacy payload を JSONB で保持する importer を作る。
  3. current entity へ正規化済みの row には `current_entity_type/current_entity_id` を付ける。
  4. `broadcasts`, `broadcastTargets`, `jobs`, `notifications`, `chat` 系を archive 対象として流す。
  5. 件数・kind 別 summary を残す。
- **リスクとロールバック**:
  - リスク: JSONB payload が大きくなりすぎる。
    - 対策: payload と index 対象列を分ける。
  - リスク: current entity との link が曖昧になる。
    - 対策: deterministic legacy key と current key を両方保持する。
  - ロールバック: archive table を別 migration に切り、current core table に影響させない。
- **テスト計画**:
  - archive table への upsert が再実行可能であること
  - kind 別件数が inventory と整合すること
  - current entity link が代表サンプルで追えること
- **未決事項**:
  - archive を本番 DB に置くか、別 project/別 schema に逃がすか
  - chat/notification payload をどこまで正規化 index するか

