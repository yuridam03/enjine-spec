### 発注書送受信イベントを案件チャットへ自動投稿
- **背景/目的**:
  現在の発注書送信・承認・差し戻し・取消は status 更新と通知作成で完結しており、案件に紐づく chat room には痕跡が残らない。取引先要望どおり、案件チャット上に system message を自動投稿し、当事者がチャットタイムラインだけで発注書の進行を追えるようにする。
- **非ゴール**:
  発注書 PDF の自動添付、メッセージ既読仕様変更、チャット通知 type 追加、発注書 `completed` の投稿、Slack/メール送信はやらない。
- **関連する過去plan**:
  [2026-04-04_purchase-order-approval-db-auth-plan.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_purchase-order-approval-db-auth-plan.md)
  発注書 status route の current source of truth。
  [2026-04-07_runtime-chat-rehang-review.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-07_runtime-chat-rehang-review.md)
  チャット runtime を壊さない前提。今回の投稿も既存 message route 契約に寄せる。
  [2026-04-08_chat-room-default-representative-only.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_chat-room-default-representative-only.md)
  初期参加者仕様の follow-up。system message は既存 room にのみ投稿する。
- **前提条件・制約**:
  既存 `messages` row は `sender_user_id` 必須なので、完全匿名の system user は新設しない。
  今回は actor user を `sender_user_id` に保持しつつ、`message_kind='system'` を追加して UI だけシステム表示に寄せる。
  対象イベントは `send / approve / reject / cancel` の 4 つで固定し、同一 status への二重投稿は route の idempotency 境界に従う。
  message 内容には発注書番号と event 文言を含めるが、長い備考や rejection reason の全文は載せない。差し戻し理由は 120 文字まで truncate する。
- **設計方針**:
  DB に `messages.message_kind text not null default 'user' check in ('user','system')` を追加し、chat messages API response に `messageKind` を返す。
  purchase order status route 成功後、order に紐づく `chat_room_id` を取得して `messages` insert を行う共通 helper `postPurchaseOrderSystemMessage(...)` を呼ぶ。
  system message content は固定テンプレートにし、例:
  `発注書 PO-0001 が送信されました`
  `発注書 PO-0001 が承認されました`
  `発注書 PO-0001 が差し戻されました（理由: ...）`
  `発注書 PO-0001 が取消されました`
  UI は `messageKind === 'system'` の時だけ背景/ラベル/送信者表示を変える。既存 message schema と signed URL 処理は維持する。
- **影響範囲**:
  [supabase/migrations](/Users/uenoyama/claude_projects/enjine_app/supabase/migrations)
  `messages.message_kind` 追加。
  [src/app/api/purchase-orders/[id]/send/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/send/route.ts)
  [src/app/api/purchase-orders/[id]/approve/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/approve/route.ts)
  [src/app/api/purchase-orders/[id]/reject/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/reject/route.ts)
  [src/app/api/purchase-orders/[id]/cancel/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/cancel/route.ts)
  route success 後に投稿 helper を呼ぶ。
  [src/lib/purchase-orders/chat-events.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/chat-events.ts)
  投稿 helper 新設。
  [src/app/api/chat-rooms/[id]/messages/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/chat-rooms/[id]/messages/route.ts)
  `messageKind` を response に載せる。
  [src/components/messages/MessageBubble.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/messages/MessageBubble.tsx)
  system message 表示。
  [src/__tests__/integration/chat-rooms/messages.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/integration/chat-rooms/messages.test.ts)
  [src/app/api/purchase-orders/__tests__/status-routes.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/__tests__/status-routes.test.ts)
  回帰テスト。
- **実装ステップ**:
  1. migration で `messages.message_kind` を追加し、既存 row は `user` backfill にする。
  2. chat messages helper/response 型へ `messageKind` を追加し、`MessageBubble` で `system` 専用表示を実装する。
  3. `src/lib/purchase-orders/chat-events.ts` を新設し、order number・actor user・event type から system message row を作る共通関数を実装する。
  4. send/approve/reject/cancel route の成功後に helper を呼び、chat room 未作成時だけ silently skip する。
  5. rejection reason は helper 内で 120 文字に truncate し、system message content を固定テンプレートで生成する。
  6. purchase order status route test で `messages.insert` 相当の helper 呼び出し、chat messages integration test で `messageKind='system'` 表示を確認する。
- **リスクとロールバック**:
  ルート失敗時に status 更新だけ成功して message 投稿が落ちる可能性がある。今回の優先は発注書 status 正本なので、message 投稿失敗は `console.error` に落として status API 自体は成功させる。
  ロールバックは `message_kind` migration と route/helper/UI 変更を戻す。既存 user message には影響しない。
- **テスト計画**:
  send/approve/reject/cancel それぞれで system message helper が 1 回だけ走ること。
  reject で長い理由が truncate されること。
  chat messages API response に `messageKind` が含まれ、`system` message は通常 bubble と異なる表示になること。
- **未決事項**:
  `completed` を system message 対象に含めるかは今回は扱わない。対象は 4 イベント固定で着手してよい。
