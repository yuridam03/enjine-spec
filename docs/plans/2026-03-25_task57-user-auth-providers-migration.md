### 57. Google/Apple認証 DB設計整合（user_auth_providers移行）
- **背景/目的**:
  - `docs/plans/2026-03-24_full-audit-report.md` で、Task 46 の設計判断と実装が乖離していると確認された。Plan / `MEMORY.md` は `user_auth_providers` テーブル方式だが、現行実装は `users.google_id` / `users.apple_id` / `users.email` 直持ちと `upsert_social_user` RPC に寄っている。
  - 現行コードを確認したところ、Google / Apple callback は `src/app/api/auth/google/callback/route.ts` と `src/app/api/auth/apple/callback/route.ts` から `upsert_social_user` を呼び、`src/app/profile/page.tsx` は `users.google_id` / `users.apple_id` を直接見てログイン方法を表示している。`users.email` は実運用コードでは RPC 内のアカウントリンクと Profile のテスト用 fixture が主用途だった。
  - Task 56 で追加した LINE 連携解除は `users.line_user_id` と `line_notification_enabled` を前提にしているため、今回の移行では「認証の正」と「LINE 通知/解除の互換列」を切り分ける必要がある。
- **非ゴール**:
  - Google / Apple / LINE 以外の新規認証プロバイダ追加
  - メール/パスワード認証の追加
  - 既存 JWT 形式 (`auth_provider`, `line_user_id`) の全面変更
  - Task 46 の Notion 紐付け是正そのもの
  - LINE 解除の意味を「アカウント削除」に変更すること
- **関連する過去plan**:
  - [2026-03-24_full-audit-report.md](./2026-03-24_full-audit-report.md)
  - [2026-03-16_google-apple-auth.md](./2026-03-16_google-apple-auth.md)
  - [2026-03-16_google-apple-auth-1_provider-foundation.md](./2026-03-16_google-apple-auth-1_provider-foundation.md)
  - [2026-03-16_google-apple-auth-1_schema-core.md](./2026-03-16_google-apple-auth-1_schema-core.md)
  - [2026-03-25_task56-line-account-unlink.md](./2026-03-25_task56-line-account-unlink.md)
- **前提条件・制約**:
  - `MEMORY.md` の確定判断は「Google/Apple認証: user_auth_providers テーブル新設、upsert_social_user RPC」。今回の Plan はその判断に実装を戻すためのものとする。
  - `users.line_user_id` は `src/lib/notifications/line-messaging.ts`、`src/app/api/auth/line/login/route.ts`、`src/app/api/auth/line/callback/route.ts`、Task 56 のテスト群から参照されている。LINE 通知と解除導線を壊さないため、即時削除は不可。
  - `users.google_id` / `users.apple_id` は runtime では Profile 表示、auth callback の戻り値型、`src/types/database.ts` / `src/types/domain.ts` / `src/lib/users/helpers.ts`、関連テスト群で利用されている。移行後はこれらの参照を `user_auth_providers` 由来へ置き換える必要がある。
  - `users.email` は Google / Apple callback のメールリンク判定に使われているが、実アプリの read path は薄い。認証テーブル移行後も canonical email をどこに残すかを明示しないと、メール一致リンクと将来のプロフィール参照が曖昧になる。
  - RLS は現状 `users` テーブルにしか存在しない。新テーブル追加時に provider identifier を同一企業メンバーへ漏らさない policy が必要。
- **設計方針**:
  - 認証の正は `user_auth_providers` に統一する。対象 provider は `line` / `google` / `apple` の 3 種で、`UNIQUE(provider, provider_user_id)` と `UNIQUE(user_id, provider)` により「1 provider ID = 1 user」「1 user = provider ごとに 1 連携」を保証する。
  - `users.google_id` と `users.apple_id` は staged rollout 中の互換列として一時維持し、57-2/57-3 で callback が新 RPC に切り替わり、57-4 で Profile / helper / fixture が provider table 読みに移った後に削除する。`users.email` は verified な連携メールの canonical 値として残し、`user_auth_providers.email` / `email_verified` / `metadata` は provider ごとの claim 保存に使う。
  - `users.line_user_id` は LINE Messaging API と Task 56 の解除 UX のために互換列として残す。ただし auth 解決の primary key ではなく、`user_auth_providers(provider='line')` と同期される投影列として扱う。
  - callback は Google / Apple / LINE すべて provider-table aware な RPC に寄せる。Task 56 の unlink は provider row を削除せず、LINE 側 deauthorize と `line_notification_enabled=false` のみを行う。
  - Profile などの UI は `user_auth_providers` を読んで連携状況を表示する。JWT の `auth_provider` と `line_user_id` は互換維持し、SMS/企業参加後の再発行箇所は大枠維持する。
- **影響範囲**:
  - DB: `supabase/migrations/`、`supabase/seed.sql`、`src/types/database.ts`、DB 統合テスト
  - Auth API: Google / Apple / LINE callback、関連 RPC
  - LINE 連携解除と通知: `src/app/api/auth/line/*`、`src/lib/auth/line.ts`、`src/lib/notifications/line-messaging.ts`
  - UI / helpers: `src/app/profile/page.tsx`、`src/lib/users/helpers.ts`、`src/types/domain.ts`
  - テスト: auth integration / unit tests、profile tests、database tests
- **実装ステップ**:
  - 実装ステップ見積もりは 14 以上、推定変更ファイル数は 20 前後。`enjine-acp-core` の分割基準を超えるため、親 Task は 4 サブPlan に分割する。
  - サブタスク一覧:

    | # | サブPlan | 概要 | 依存 |
    |---|---|---|---|
    | 57-1 | `docs/plans/2026-03-25_task57-1_auth-provider-schema-migration.md` | `user_auth_providers` 新設、既存データ移行、RLS、型/DBテスト更新 | なし |
    | 57-2 | `docs/plans/2026-03-25_task57-2_social-callback-provider-migration.md` | Google / Apple callback を provider table ベースへ移行 | 57-1 |
    | 57-3 | `docs/plans/2026-03-25_task57-3_line-provider-alignment.md` | LINE login/unlink/通知を provider table と整合させる | 57-1 |
    | 57-4 | `docs/plans/2026-03-25_task57-4_profile-types-test-cleanup.md` | Profile/UI・app types・最終 cleanup（legacy column撤去） | 57-1, 57-2, 57-3 |
- **リスクとロールバック**:
  - リスク: backfill 後に `user_auth_providers` と `users.line_user_id` / `users.email` がズレる。
    - 対策: migration で backfill → validation query → callback/RPC を dual-write へ切り替える順序を守る。
  - リスク: Task 56 の unlink が provider row 削除に巻き込まれ、再連携時に別アカウント化する。
    - 対策: unlink では provider row を削除しない方針を固定し、Task 56 の回帰テストを再利用する。
  - リスク: `users.google_id` / `users.apple_id` 削除で Profile や fixture が大量に壊れる。
    - 対策: Subtask 57-4 で provider query helper と fixture 更新を集中的に扱う。
  - ロールバック:
    1. callback の呼び先を旧 RPC (`upsert_social_user` / `upsert_line_user`) に戻す。
    2. provider table 導入 migration を revert し、`users.google_id` / `users.apple_id` を復旧する。
    3. Profile / テストの provider table 読みを旧列参照へ戻す。
- **テスト計画**:
  - DB: backfill 件数、unique 制約、RLS、RPC の新規/既存/メールリンク挙動
  - Auth: Google / Apple callback、LINE callback、cross-provider linking、Task 56 unlink 回帰
  - UI: Profile の連携表示、LINE 解除導線、JWT 再発行経路の後方互換
  - 検証コマンド候補: `npm run type-check`, `npm test -- src/__tests__/integration/auth/...`, `npm test -- src/app/profile/page.test.tsx`, `npm test -- src/__tests__/integration/database.test.ts`
- **未決事項**:
  - なし。`users.email` は canonical verified email として残し、provider ごとのメール差分は `user_auth_providers.email` / `metadata` に閉じ込める前提で着手する。
