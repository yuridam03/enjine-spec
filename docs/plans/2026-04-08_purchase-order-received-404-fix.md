### 発注書受信分で404エラーが出る不具合修正
- **背景/目的**:
  取引先報告の「受信した発注書から 404」は、現行実装では `src/lib/notifications/helpers.ts` の `getNotificationLink()` が発注書通知を存在しない `/company/purchase-orders` へ飛ばしていることが主因とみなせる。アプリの実在 route は `src/app/(protected)/purchase-orders/page.tsx` と `src/app/(protected)/purchase-orders/[id]/page.tsx` なので、通知から受信側の発注書詳細へ確実に到達できるリンクへ修正する。
- **非ゴール**:
  発注書一覧/詳細 route の再設計、権限制御変更、通知 type 追加、purchase order schema 変更、404 以外の purchase order UX 改修はやらない。
- **関連する過去plan**:
  [2026-04-04_job-posting-notification-link-404.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_job-posting-notification-link-404.md)
  通知リンク 404 を helper 層で直した直近 precedent。
  [2026-04-04_purchase-order-approval-db-auth-plan.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_purchase-order-approval-db-auth-plan.md)
  発注書通知/承認導線の現行前提。
- **前提条件・制約**:
  発注書通知の `reference_id` は purchase order id を保持している前提で進める。
  発注元/受注先のどちら向け通知でも、対象 order を閲覧できるユーザーなら `/purchase-orders/{id}` で共通に開けるものとする。
  `reference_id` が `null` の既存通知は残る可能性があるため、fallback route は一覧 `/purchase-orders` に寄せる。
- **設計方針**:
  `getNotificationLink()` の purchase order 系 case を `referenceId ? /purchase-orders/${referenceId} : /purchase-orders` へ変更する。
  一覧 route に `role=receiving` などの推測 query は付けない。通知からはまず対象詳細へ落とし、詳細 fetch 側の権限に委ねる。
  404 の原因は helper に限定し、notification row 生成や status route には手を広げない。
- **影響範囲**:
  [src/lib/notifications/helpers.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/notifications/helpers.ts)
  発注書通知リンクの返却先変更。
  [src/lib/notifications/helpers.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/notifications/helpers.test.ts)
  purchase order case の期待値更新。
  [src/components/notifications/NotificationItem.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/notifications/NotificationItem.tsx)
  helper 依存のため回帰確認対象。
- **実装ステップ**:
  1. `src/lib/notifications/helpers.ts` の `purchase_order_*` case を `/purchase-orders/${referenceId}` fallback `/purchase-orders` に変更する。
  2. `src/lib/notifications/helpers.test.ts` の purchase order expectations を detail route 基準へ更新する。
  3. `NotificationItem` の click 先が helper 以外で上書きされていないことを確認し、コード変更不要ならそのままにする。
  4. 受信側/発注側いずれの通知でも detail route が権限エラーではなく表示可能であることを integration か手動 smoke 手順に追加する。
- **リスクとロールバック**:
  既存通知の `reference_id` が欠けているケースでは一覧へ飛ぶだけなので後方互換は保てる。
  ロールバックは helper/test の 2 ファイルを戻すだけで済む。
- **テスト計画**:
  `src/lib/notifications/helpers.test.ts` で `purchase_order_sent/approved/rejected/cancelled` が detail route を返すこと。
  手動 smoke で受信側通知から発注書詳細が 404 にならないこと。
- **未決事項**:
  なし。通知リンクは detail route 優先で固定して着手してよい。
