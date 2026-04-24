### 61. incompatible legacy media rescue
- **背景/目的**:
  - `60` で company media の `545 / 558` は owned storage へ移せたが、`13` 件は oversized または非対応 MIME のため legacy URL のまま残った。
  - ただし、これらの一部は画像として救済可能であり、できるだけ current product に載せ替えたい。
- **非ゴール**:
  - 非画像ファイルを logo / photo として無理に current schema に入れること
  - この task だけで archive payload 内の全 media を救済すること
- **関連する過去plan**:
  - [2026-03-26_task60_legacy-media-owned-storage-migration.md](./2026-03-26_task60_legacy-media-owned-storage-migration.md)
  - [2026-03-26_task43-9_migration-reconciliation.md](./2026-03-26_task43-9_migration-reconciliation.md)
- **前提条件・制約**:
  - current owned storage は company image として `image/jpeg` / `image/png` を前提にしている。
  - `logo_url` に文書・音声などを入れるのは不正。
  - 画像であっても 8MB 制約を超えるものは変換・圧縮が必要。
- **設計方針**:
  - `60` の failed rows を起点に rescue manifest を作る。
  - 実バイナリを取得し、magic / decode 可否で `convertible_image` / `non_image` / `unreadable` を分類する。
  - `convertible_image` は JPEG/PNG へ変換・圧縮して owned storage へ載せ替える。
  - `non_image` は current field へは入れず、exception manifest と archive metadata に残す。
- **影響範囲**:
  - `scripts/legacy/` の media rescue / transform script
  - `companies.logo_url`
  - `docs/reference/` の migration note
- **実装ステップ**:
  1. `task60` の failed rows を抽出して rescue candidates を作る。
  2. バイナリ判定と変換方針を実装する。
  3. 変換可能な画像を owned storage へ再アップロードする。
  4. `companies.logo_url` を rescue URL へ再差し替えする。
  5. rescue 不可 rows の exception manifest を保存する。
- **リスクとロールバック**:
  - リスク: 壊れた変換結果で logo を悪化させる。
    - 対策: 変換成功時だけ current table を更新し、failed row は旧 URL のまま残す。
  - ロールバック: `task60` の copy result / old source URL を根拠に元 URL へ戻せるようにする。
- **テスト計画**:
  - failed 13 件の分類件数が固定されること
  - rescue 成功 rows の owned URL が `200` を返すこと
  - rescue 後に legacy logo 件数が減ること
- **未決事項**:
  - HEIC / DNG をどこまで許容して rescue するか
  - 非画像ファイルを別 bucket に原本保全するか
