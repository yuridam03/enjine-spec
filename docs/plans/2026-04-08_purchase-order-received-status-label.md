### 発注書受信側のステータス文言を受信済みに修正
- **背景/目的**:
  `src/components/purchase-orders/PurchaseOrderStatusBadge.tsx` は内部 status `sent` を常に `送信済み` と表示するため、`src/app/(protected)/purchase-orders/page.tsx` の `受注` タブでも同じ文言が出てしまう。内部 enum はそのままに、受信側画面だけ `受信済み` 表示へ切り替えて UX のねじれをなくす。
- **非ゴール**:
  DB status enum 変更、API response 変更、送受信ロジック変更、通知文言変更はやらない。
- **関連する過去plan**:
  [2026-04-08_purchase-order-received-404-fix.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_purchase-order-received-404-fix.md)
  同じ受信側発注書 UX の follow-up。
- **前提条件・制約**:
  内部 status 値 `sent` は既存 route / notification / PDF と整合しているため変更しない。
  文言変更は「受信側ビューで sent をどう見せるか」に限定し、発注側ビューは `送信済み` のまま残す。
  詳細画面では current user から受信側/発注側を判定できる。
- **設計方針**:
  `PurchaseOrderStatusBadge` に view context を追加し、`status === 'sent' && audience === 'receiving'` の時だけ `受信済み` を返す。
  `PurchaseOrdersPage` は `role === 'receiving'` の時だけ badge へ `audience="receiving"` を渡す。
  `PurchaseOrderDetailPage` は current user/company と order の `receivingCompanyId` / `orderingCompanyId` から audience を決めて渡す。
  internal status filter label は別件にしない。今回の scope では select option の `sent=送信済み` も、受信タブ時だけ `受信済み` へ出し分ける。
- **影響範囲**:
  [src/components/purchase-orders/PurchaseOrderStatusBadge.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/purchase-orders/PurchaseOrderStatusBadge.tsx)
  audience-aware label 追加。
  [src/app/(protected)/purchase-orders/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/page.tsx)
  受注タブ時の badge / filter label 出し分け。
  [src/app/(protected)/purchase-orders/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/[id]/page.tsx)
  detail header badge の audience 判定。
  [src/components/purchase-orders/PurchaseOrderStatusBadge.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/purchase-orders/PurchaseOrderStatusBadge.test.tsx)
  [src/app/(protected)/purchase-orders/page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/page.test.tsx)
  回帰テスト。
- **実装ステップ**:
  1. `PurchaseOrderStatusBadge` に `audience?: 'ordering' | 'receiving'` prop を追加し、`sent` の表示ラベルだけ出し分ける。
  2. `PurchaseOrdersPage` で active role を badge prop に渡し、status filter option も role に応じて `送信済み/受信済み` を切り替える。
  3. `PurchaseOrderDetailPage` で current user の company が受信側かどうかを判定し、受信側 detail だけ `audience="receiving"` を渡す。
  4. badge unit test と list/detail test を更新し、発注側は `送信済み`、受信側は `受信済み` になることを固定する。
- **リスクとロールバック**:
  view context 判定を誤ると発注側まで `受信済み` になる。role 判定は page 側で明示し、badge 自体は label switch のみとする。
  ロールバックは prop 追加を戻すだけで済む。
- **テスト計画**:
  `PurchaseOrderStatusBadge.test.tsx` で `status='sent'` の audience ごとの差分を確認。
  `purchase-orders/page.test.tsx` で `受注` タブ選択時の filter label と badge 文言を確認。
  `purchase-orders/[id]/page` の受信側 detail で `受信済み` が出ることを確認。
- **未決事項**:
  なし。内部 enum は `sent` 維持、表示だけ出し分けで固定してよい。
