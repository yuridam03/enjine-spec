### 59. legacy users 正規化と auth 統合
- **背景/目的**:
  - `43-9` 時点で root legacy `users` は current auth schema に未統合。
  - current test env では company placeholder user があるだけで、legacy user identity の本格移行は未了。
- **非ゴール**:
  - 既存 social auth 実装を全面刷新すること
  - すべての legacy 行動履歴を current user に完全紐付けすること
- **関連する過去plan**:
  - [2026-03-25_task43-6_core-migration-hardening.md](./2026-03-25_task43-6_core-migration-hardening.md)
  - [2026-03-25_task43-7_legacy-archive-tables.md](./2026-03-25_task43-7_legacy-archive-tables.md)
  - [2026-03-25_task57-1_auth-provider-schema-migration.md](./2026-03-25_task57-1_auth-provider-schema-migration.md)
  - [2026-03-25_task43-9_migration-reconciliation.md](./2026-03-25_task43-9_migration-reconciliation.md)
- **前提条件・制約**:
  - legacy `users` には message/template oriented row が混ざる。
  - current auth は `user_auth_providers` ベースへ寄せる方針に移行中。
- **設計方針**:
  - root legacy `users` を profile candidate と non-profile row に分類する。
  - current `users` / `user_auth_providers` へ移す対象だけを正規化する。
  - unresolved row は archive link を残したまま defer できる形にする。
- **影響範囲**:
  - `scripts/legacy/` の users classifier / importer
  - `users`, `user_auth_providers`
  - auth callback 後の既存 user linking
- **実装ステップ**:
  1. root legacy `users` の shape を分類する。
  2. current profile row へ移せる条件を定義する。
  3. `users` / `user_auth_providers` importer を作る。
  4. duplicate / collision policy を決める。
  5. representative user を current session で確認する。
- **リスクとロールバック**:
  - リスク: auth linking collision で既存ログインを壊す。
    - 対策: importer は dry-run と collision report を必須にする。
  - ロールバック: imported provider link を prefix/id で限定して削除可能にする。
- **テスト計画**:
  - profile candidate / deferred candidate の分類件数が出ること
  - imported user sample が current profile として読めること
  - provider collision が一覧化されること
- **未決事項**:
  - root legacy users のうち何件を current profile に昇格させるか
  - social provider ごとの trust rule を分けるか

