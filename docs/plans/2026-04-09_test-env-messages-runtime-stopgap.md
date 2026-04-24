### test環境 /messages 起点の next-server ハング再発止血
- **背景/目的**:
  - `2026-04-07 16:39 JST` と `2026-04-09 12:44 JST` に、test 環境 `enjine-test` が `/messages/...` 起点で `504 Gateway Time-out` を再発した。
  - 直近の stall capture では `systemd` 上は `active` のまま `next-server` が HTTP 無応答化し、`Memory` は `892MB peak`、再起動後も短時間で `971MB` まで再上昇した。
  - `src/lib/supabase/admin.ts` の server admin client singleton 化、`src/middleware.ts` の DB query 撤廃、upload 3 ルートの二重保持削減は既に `master` へ反映済みで、それでも再発している。
  - したがって今回は「真因の断定」ではなく、`chat/messages/realtime` 系ホットパスを test 環境で先に止血し、`/messages` 起点の再ハングを止めることを目的にする。
- **非ゴール**:
  - 発注書 PDF、search route、company merge、purchase-order 本体など他領域へ調査範囲を広げない。
  - root/nginx/systemd timer 変更はこの Plan に含めない。
  - Realtime を全廃しない。本番の product contract は維持し、test 環境向け stopgap を優先する。
- **関連する過去plan**:
  - `/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-06_middleware-db-query-removal-root-cause.md`
  - `/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-06_supabase-admin-client-singleton-memory-leak-mitigation.md`
  - `/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-06_upload-route-double-buffer-mitigation.md`
  - `/Users/uenoyama/claude_projects/enjine_app/docs/reference/2026-04-07_test-env-stall-review.md`
- **前提条件・制約**:
  - 再発起点は nginx access 上 `/messages/chrm_*` が最初で、以後 `/admin` まで波及している。共通層リークである可能性は高いが、直近の product-surface としては chat/messages が最優先である。
  - `src/hooks/useRealtimeMessages.ts` と `src/components/notifications/NotificationBell.tsx` は browser 側 Supabase client を持ち、tab 内 channel を張る。
  - `src/components/messages/MessageThread.tsx` は realtime event ごとに `GET /messages?limit=1` と `POST /messages/read` を打つ。
  - `src/app/api/chat-rooms/[id]/messages/route.ts` は signed URL 生成と broadcast を含み、メッセージ API の hottest path である。
  - 取引先確認が詰まっているため、test 環境だけで無効化できる stopgap を先に入れる方が価値が高い。
- **設計方針**:
  - stopgap は `NEXT_PUBLIC_DISABLE_SUPABASE_REALTIME=1` を browser 向け feature flag として導入し、test 環境では `NotificationBell` と `useRealtimeMessages` の realtime subscribe を行わず polling へ落とす。
  - 本番互換性を壊さないため、flag 未設定時の挙動は現状維持とする。
  - `MessageThread` は polling fallback を持たないため、flag 有効時だけ `GET /messages?limit=1` の polling loop を追加し、既存の in-flight dedupe を再利用して多重 fetch を防ぐ。
  - `NotificationBell` は既に polling fallback を持つので、flag 有効時は subscribe 自体を行わず polling 専用モードで起動する。
  - `/api/chat-rooms/[id]/messages` route には追加で phase timing と attachment/broadcast 件数ログを入れ、次回 stall capture 時に API 側ボトルネックが追いやすいようにする。
  - ここでは SSE/WebSocket への全面置換はせず、test 環境の安定化を優先する。
- **影響範囲**:
  - `/Users/uenoyama/claude_projects/enjine_app/src/lib/config/runtime.ts`（新規）
  - `/Users/uenoyama/claude_projects/enjine_app/src/hooks/useRealtimeMessages.ts`
  - `/Users/uenoyama/claude_projects/enjine_app/src/components/notifications/NotificationBell.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/components/messages/MessageThread.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/app/api/chat-rooms/[id]/messages/route.ts`
  - `/Users/uenoyama/claude_projects/enjine_app/src/hooks/useRealtimeMessages.test.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/components/notifications/NotificationBell.test.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/components/messages/MessageThread.test.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/__tests__/integration/chat-rooms/messages.test.ts`
- **実装ステップ**:
  1. `src/lib/config/runtime.ts` を新規追加し、`isSupabaseRealtimeDisabled()` を定義する。browser では `NEXT_PUBLIC_DISABLE_SUPABASE_REALTIME === '1'` を返し、server import でも安全に読める実装にする。
  2. `src/hooks/useRealtimeMessages.ts` に flag 分岐を追加する。flag 有効時は `createClient().channel(...)` を作らず即 return し、既存 cleanup / removeChannel path を通らないようにする。あわせて `useChatRoomPolling` を `MessageThread` 側で使える前提で export 維持する。
  3. `src/components/notifications/NotificationBell.tsx` を修正し、flag 有効時は realtime subscribe を行わず `startPollingFallback()` のみで unread count を更新する。visibilitychange と custom event sync は維持し、polling interval は常に 1 本だけに固定する。
  4. `src/components/messages/MessageThread.tsx` を修正し、flag 有効時のみ `useChatRoomPolling(15000, ...)` で `fetchLatestRealtimeMessage()` を呼ぶ。既存 `realtimeRefetchState` と `markMessagesRead` dedupe を使い回し、flag 無効時の realtime subscribe path はそのまま維持する。
  5. `src/app/api/chat-rooms/[id]/messages/route.ts` に timing log を追加する。少なくとも `messages query`, `sender/company lookup`, `signed URL generation`, `broadcast` の 4 段階について `console.info('[chat-messages]', { phase, chatRoomId, durationMs, ... })` を出し、既存 response shape と status code は変えない。
  6. test を追加/更新する。`useRealtimeMessages.test.tsx` は flag 有効時に `createClient().channel` が呼ばれないこと、`NotificationBell.test.tsx` は flag 有効時に polling が 1 本だけ動くこと、`MessageThread.test.tsx` は flag 有効時に polling で latest fetch が走り read sync が重複しないこと、`messages.test.ts` は timing log 追加で既存 route 契約が壊れていないことを固定する。
  7. test 環境 `.env.production` に `NEXT_PUBLIC_DISABLE_SUPABASE_REALTIME=1` を追加して deploy し、`/messages` room 切替と `/admin` 往復で最低 45 分の soak を行う。受け入れ基準は `504` が再発しないこと、`systemctl status enjine-test` の memory が `500MB` を大きく超えて単調増加しないこと。
- **リスクとロールバック**:
  - flag 有効時は message 反映が polling 粒度ぶん遅れる。test 環境 stopgap としては許容するが、本番に同じ env を入れない。
  - `NEXT_PUBLIC_DISABLE_SUPABASE_REALTIME` を本番へ誤投入すると chat/notification の即時性が落ちる。`.env.production` 変更は test 環境に限定し、handoff 文面にも「test only」を明記する。
  - timing log は出力量が増えるが、`/messages` hot path の切り分け優先度が高いため今回は許容する。
  - ロールバックは code revert と env 削除で可能。flag 無効時の挙動を壊さない設計なので、最悪 env を消せば現状復帰できる。
- **テスト計画**:
  - `npm test -- src/hooks/useRealtimeMessages.test.tsx src/components/notifications/NotificationBell.test.tsx src/components/messages/MessageThread.test.tsx src/__tests__/integration/chat-rooms/messages.test.ts`
  - `npm run build`
  - test 環境手動確認:
    - `/messages` を複数 room で往復
    - `/messages` と `/admin` を交互に開く
    - unread count が polling で更新されること
    - 45 分 soak で `504` が出ないこと
- **未決事項**:
  - なし。この batch は test 環境 stopgap を入れるところまでを done 条件とする。根本 RCA は次回 stall capture と timing log を前提に別 task で続ける。
