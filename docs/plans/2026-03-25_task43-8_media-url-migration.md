### 43-8. media / URL migration
- **背景/目的**:
  - legacy company/project データには `iconURL`, `coverURL`, GCS URL など media 参照が多く含まれている。
  - current test env では URL 文字列をそのまま持ち込めても、本番では URL の生存性・権限・将来の保守性が問題になる。
  - media と URL を current 運用に耐える形へ切り分けて移す。
- **非ゴール**:
  - 本 task 内で全 UI のデザイン調整まで行うこと
  - 旧 GCS バケットを即時廃止すること
- **関連する過去plan**:
  - [2026-03-25_task43-6_core-migration-hardening.md](./2026-03-25_task43-6_core-migration-hardening.md)
  - [2026-03-25_task43-7_legacy-archive-tables.md](./2026-03-25_task43-7_legacy-archive-tables.md)
- **前提条件・制約**:
  - 旧 URL には public 参照可能なものと、将来失効しうるものが混在している可能性がある。
  - media 実体コピーは容量と転送コストを伴うため、先に inventory と到達性確認が必要。
  - current app は logo/photo URL を string 配列で保持するため、まずは参照可否の整理が必要。
- **設計方針**:
  - `legacy_media_refs` 的な中間リストを作り、URL/owner kind/owner id/用途を抽出する。
  - まず availability check を行い、`keep`, `copy`, `missing` に分類する。
  - `copy` 対象のみ current storage へ移し、current table を差し替える。
- **影響範囲**:
  - `scripts/legacy/` の media inventory / copy script
  - current `companies.logo_url`, `photo_urls` など
  - 必要なら Supabase Storage
- **実装ステップ**:
  1. legacy payload から media URL を抽出する。
  2. HEAD/GET で生存確認し、件数を分類する。
  3. copy 方針を `keep current URL / copy into new storage / drop` に分ける。
  4. current table の URL を差し替える script を作る。
  5. 失敗 URL のレポートを残す。
- **リスクとロールバック**:
  - リスク: 大量 URL チェックで外部ストレージに負荷をかける。
    - 対策: chunking と rate limit を入れる。
  - リスク: URL copy 後に current table と不整合が出る。
    - 対策: dry-run manifest を先に生成する。
  - ロールバック: old URL を別列/manifest に残し、差し戻せるようにする。
- **テスト計画**:
  - media inventory 件数が company/project 件数と概ね整合すること
  - copy manifest が再実行可能であること
  - representative logo/photo が current app で表示できること
- **未決事項**:
  - 本番では旧 GCS を残すか、完全に切るか
  - project 添付ファイルまで同 task で扱うか

