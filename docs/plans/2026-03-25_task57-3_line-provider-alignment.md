### 57-3. Google/Apple認証移行: LINE provider 統合・unlink/notification 整合
- **背景/目的**:
  - `user_auth_providers` を auth の正にするなら、LINE だけ `upsert_line_user` と `users.line_user_id` を auth source に残すのは責務分裂になる。
  - 一方で Task 56 の unlink は `users.line_user_id` と `line_notification_enabled` を前提にしている。今回の移行では LINE auth を provider table に寄せつつ、Task 56 の互換列と挙動を維持する。
- **非ゴール**:
  - LINE unlink を「provider row 削除」に変更すること
  - LINE Messaging API の送信経路を provider table 参照へ全面変更すること
  - Google / Apple callback の詳細変更
- **関連する過去plan**:
  - [2026-03-12_line-login.md](./2026-03-12_line-login.md)
  - [2026-03-25_task56-line-account-unlink.md](./2026-03-25_task56-line-account-unlink.md)
  - [2026-03-25_task57-1_auth-provider-schema-migration.md](./2026-03-25_task57-1_auth-provider-schema-migration.md)
- **前提条件・制約**:
  - `users.line_user_id` は `sendLineNotification` と unlink start/callback が直接参照しているため残す。
  - LINE の user ID は deauthorize 後も不変という Task 56 の前提は継続する。
  - unlink 完了時に provider row を消すと、再連携時の同一 user 解決が崩れるため採用しない。
- **設計方針**:
  - LINE login callback は新 RPC `upsert_auth_provider_user(provider='line')` へ切り替える。`users.line_user_id` は RPC 内で provider row と同時に同期する。
  - `upsert_line_user` は wrapper へ落とし、旧呼び出しが残っていても provider table を経由するようにする。
  - unlink は provider row を削除しない。LINE 側 deauthorize、`line_notification_enabled=false`、アプリ JWT の条件付き削除という Task 56 の意味論を維持する。
  - unlink start/callback は `users.line_user_id` を互換列として参照しつつ、必要なら `user_auth_providers(provider='line')` の存在/一致も確認して不整合を早期検知する。
  - LINE Messaging API は当面 `users.line_user_id` を読む。provider table への移行は別タスクに広げず、今回の scope では mirror の整合を保証する。
- **影響範囲**:
  - `src/app/api/auth/line/callback/route.ts`
  - `src/app/api/auth/line/login/route.ts`
  - `src/lib/auth/line.ts`
  - `src/lib/notifications/line-messaging.ts`
  - `src/__tests__/integration/auth/line-callback.test.ts`
  - `src/__tests__/integration/auth/line-login-unlink-start.test.ts`
  - `src/__tests__/integration/auth/line-unlink.test.ts`
  - `src/__tests__/integration/auth/line-callback-auth-provider.test.ts`
  - `src/__tests__/unit/notifications/line-messaging.test.ts`
- **実装ステップ**:
  1. LINE callback の login path を新 RPC 呼び出しへ置き換え、返却 user から従来どおり JWT を発行する。`upsert_line_user` は wrapper 化して互換を保つ。
  2. unlink start/callback に provider row の整合チェックを追加し、`users.line_user_id` と `user_auth_providers(provider='line')` がズレた場合は失敗させる。
  3. unlink 完了時は provider row を残したまま LINE deauthorize と `line_notification_enabled=false` のみを実行し、Task 56 の redirect / session clear 挙動を維持する。
  4. `src/lib/notifications/line-messaging.ts` は `users.line_user_id` 依存を維持しつつ、mirror 前提が壊れた場合のログとテストを追加する。
  5. LINE callback / unlink / notification の回帰テストを更新し、再連携時に同一 user へ戻ることを確認する。
- **リスクとロールバック**:
  - リスク: provider row と `users.line_user_id` の dual-write が壊れる。
    - 対策: RPC で同期責務を一本化し、app から別々に更新しない。
  - リスク: unlink 失敗時に notification flag だけ落ちる/落ちない半端な状態になる。
    - 対策: Task 56 のエラーハンドリングを維持し、deauthorize 成功後にのみ DB 更新する順序を守る。
  - ロールバック: LINE callback の RPC 呼び先を旧 wrapper に戻し、provider row 整合チェックを外す。
- **テスト計画**:
  - LINE login: 新規作成 / 既存ログイン / `auth_provider: line`
  - LINE unlink start: 未認証拒否、`line_user_id` 未設定拒否、provider row 不整合拒否
  - LINE unlink: LINE起点 logout、Google/Apple起点 session 維持、mismatch 拒否
  - Notification: `line_user_id` null / disabled / normal send の既存 unit tests 再確認
- **未決事項**:
  - なし。Task 56 の意味論維持を最優先とする。
