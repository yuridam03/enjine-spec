### 発注書イベント通知リンクの404不具合を送信取消承認完了まで含めて修正
- **背景/目的**:
  発注書まわりの通知リンクで 404 が残っており、送信・取消・承認・完了の全イベントで遷移先を統一して点検する必要がある。既存の `受信分404` task の延長ではあるが、今回は通知イベント一式の link contract を揃えて潰す。
- **非ゴール**:
  発注書ステータス enum の rename、通知ドメイン名の変更、通知一覧 UI redesign はやらない。
- **関連する過去plan**:
  [2026-04-08_purchase-order-received-404-fix.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_purchase-order-received-404-fix.md)
  受信分 404 修正の初回切り分け。
- **前提条件・制約**:
  現在通知 type として存在するのは `purchase_order_sent / approved / rejected / cancelled`。`completed` は未定義なので、この task で追加する。
  遷移先は purchase order detail page に統一し、送信側/受信側で別 URL を持たない。
  既存 notification row の `reference_id` は purchase order id を維持する。
- **設計方針**:
  `NotificationType` に `purchase_order_completed` を追加し、`complete` route で新通知を作成する。
  `src/lib/notifications/helpers.ts` は 5 種類すべてを `/purchase-orders/{id}` に正規化して返す。
  `src/lib/purchase-orders/notifications.ts` の title/body も completed を含めて揃え、文言/URL の source of truth を一本化する。
- **影響範囲**:
  [src/types/domain.ts](/Users/uenoyama/claude_projects/enjine_app/src/types/domain.ts)
  `NotificationType` 追加。
  [src/lib/notifications/helpers.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/notifications/helpers.ts)
  [src/lib/purchase-orders/notifications.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/notifications.ts)
  [src/app/api/purchase-orders/[id]/complete/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/%5Bid%5D/complete/route.ts)
  関連 notification helper / route tests。
- **実装ステップ**:
  1. `NotificationType` に `purchase_order_completed` を追加する。
  2. purchase order notification helper に completed 用 title/body を追加する。
  3. complete route で completed 通知を生成する。
  4. notification URL helper を sent/approved/rejected/cancelled/completed の 5 種類で同じ detail route に揃える。
  5. 既存 4 種類の regression と completed 新規追加を test で固定する。
- **リスクとロールバック**:
  notification type 追加は type exhaustiveness 崩れを起こしやすい。union の switch 漏れを type-check と unit test で潰す。
  ロールバックは completed type を戻し、helper と complete route の通知発火を削除する。
- **テスト計画**:
  5 種類の purchase-order notification が正しい detail URL を返すこと。
  complete route 実行時に `purchase_order_completed` 通知が保存されること。
  既存 sent/approved/rejected/cancelled の helper 期待値が維持されること。
- **未決事項**:
  なし。completed 通知 type を今回で正式追加する前提で固定する。
