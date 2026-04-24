### 発注書チャット連携でPDFをメッセージから直接確認できるようにする
- **背景/目的**:
  発注書イベントは案件チャットへ system message として流れているが、PDF 本体を開くには別導線が必要で、チャットから直接確認できない。system message 上から PDF を開けるようにし、発注書のやり取りを chat 内で完結しやすくする。
- **非ゴール**:
  PDF を messages bucket へ再保存すること、チャットに PDF バイナリを再アップロードすること、purchase order PDF 生成方式の刷新はやらない。
- **関連する過去plan**:
  [2026-04-08_purchase-order-chat-system-message.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_purchase-order-chat-system-message.md)
  system message 自動投稿本体。今回はその follow-up として PDF 直接確認導線だけ足す。
- **前提条件・制約**:
  `purchase_orders.pdf_url` は storage path を持つ。期限付き signed URL を message row に直接保存すると腐るのでやらない。
  チャット上の link は app-relative の保護 route にし、アクセス時に server が signed URL を発行して redirect する。
  system message text 自体は既存文言を維持し、追加は attachment/link UI のみ。
- **設計方針**:
  `/purchase-orders/{id}/download` もしくは同等の保護 route を追加し、閲覧権限チェック後に signed URL へ 302 redirect する。
  purchase-order chat event helper は `pdf_url` がある場合だけ、その download route を attachment として system message payload に含める。
  `MessageBubble` の system message branch でも `attachmentUrls` を描画できるようにし、既存 `FileAttachment` を再利用する。
  chat messages GET transform は messages bucket 以外の app-relative URL を sign しようとせず、そのまま返す。
- **影響範囲**:
  [src/app/api/purchase-orders/[id]/pdf/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/%5Bid%5D/pdf/route.ts)
  既存 PDF access ロジック参照。
  [src/app/purchase-orders/[id]/download/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/purchase-orders/%5Bid%5D/download/route.ts)
  新規 download route。
  [src/lib/purchase-orders/chat-events.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/chat-events.ts)
  もしくは同等の event helper。
  [src/components/messages/MessageBubble.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/messages/MessageBubble.tsx)
  [src/app/api/chat-rooms/[id]/messages/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/chat-rooms/%5Bid%5D/messages/route.ts)
- **実装ステップ**:
  1. purchase order PDF を権限付きで開く download route を追加する。
  2. chat event helper で PDF 存在時のみ attachment/link metadata を system message に足す。
  3. messages GET route が app-relative download link を壊さず返すように整える。
  4. `MessageBubble` の system message branch でも attachment/link UI を表示する。
  5. PDF あり/なし両ケースと unauthorized access を test で固定する。
- **リスクとロールバック**:
  signed URL を DB に永続保存するとリンク腐りの下品な地雷になるので絶対に避ける。
  download route の権限漏れが一番危険なので、既存 purchase order access helper を再利用する。
  ロールバックは download route と attachment 追加部分を戻せばよい。
- **テスト計画**:
  PDF ありイベントで system message に direct-open link が付くこと。
  PDF なしイベントで text-only のままなこと。
  download route が unauthorized user を拒否すること。
- **未決事項**:
  なし。安定 download route 方式で固定する。
