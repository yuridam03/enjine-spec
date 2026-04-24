### 発注書承認ボタンが押せない不具合修正
- **背景/目的**:
  発注書詳細画面 [page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/[id]/page.tsx) は `/api/users/me` が返す `users` テーブル最新値の `companyId` / `role` を見て承認ボタン表示を判定している。一方、承認系 status action は [status-actions.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/status-actions.ts) 内で `getCurrentUser()` の JWT スナップショット上の `company_id` / `role` を使っており、role/company 変更後に再ログインしない限り UI と API の認可結果が食い違って `403 Forbidden` になる。発注書 status action 側も DB を正本として最新 `company_id` / `role` を再検証し、承認ボタン表示と API 認可の整合を回復する。
- **非ゴール**:
  JWT 再発行フローの導入、`/api/users/me` の仕様変更、`phone_verified` 判定の stale-session 救済、発注書詳細 UI の見た目変更、purchase-order 以外の全 API への横展開、Supabase schema 変更は今回やらない。
- **関連する過去plan**:
  [2026-04-03_purchase-order-latest-user-authz.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-03_purchase-order-latest-user-authz.md)
  同件の先行調査メモ。今回の正式 Plan はこの内容を task 要件に合わせて再整理する。
  [2026-03-17_task53-5_ui.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task53-5_ui.md)
  発注書詳細画面の status 別アクション契約元。`sent + 受注側企業 + admin` が承認導線の前提。
- **前提条件・制約**:
  認証の入口は引き続き JWT cookie 検証を使い、今回 DB 正本へ寄せるのは `company_id` / `role` に限定する。`phone_verified` は既存どおり JWT 判定のまま維持する。
  修正対象は purchase-order status action に限定し、一覧/詳細 GET API まで同時に一般化しない。
  `approved_by_user_id` など route 側で `user.user_id` を参照している契約は壊さない。
  stale session の昇格/降格/会社除外は最新 DB 値で判定できる状態を担保するが、`phone_verified=false -> true` の UI/API 整合までは今回扱わない。
  latest-user lookup 失敗時の契約は新規に明文化し、実装では no-row を含む users lookup failure を 500 扱いとして整理する。
- **設計方針**:
  [status-actions.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/status-actions.ts) に JWT 検証後の `user_id` を起点として `users` テーブルの最新行を読む resolver を追加し、`requirePurchaseOrderUser()` は JWT の `phone_verified` / 認証判定を維持したまま、認可で使う `company_id` / `role` だけを DB 最新値へ差し替えた user を返す責務へ置き換える。
  `ensureTransitionPermission()` の state machine 判定と company/role 比較ロジックは維持し、比較対象の `company_id` / `role` だけを DB 最新値へ切り替える。`phone_verified` の source of truth は変更しない。
  [page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/[id]/page.tsx) は現在の表示条件の参照元として扱い、原則コード変更しない。必要があっても UI 条件の再定義は行わず API と整合させるだけに留める。
  [route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/route.ts) と `/api/users/me` の DB 参照は現状維持とし、今回の修正は status action 系 helper に閉じ込める。
  users lookup は no-row を含む失敗を 500 として扱い、追加修正の焦点を role/company の stale session 解消に限定する。
  既存の status route 本体は原則無変更とし、必要な差分が出ても新 helper の型互換対応に限定する。回帰確認は `approve/send/reject/revert/cancel/complete` の既存 route test 全件通過で閉じる。
- **影響範囲**:
  [src/lib/purchase-orders/status-actions.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/status-actions.ts)
  発注書 status action の共通認証・認可 helper。本件の主修正箇所。
  [src/app/api/purchase-orders/[id]/approve/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/approve/route.ts)
  `approved_by_user_id` を含む承認 route。DB-backed user へ差し替え後も既存契約が維持されるか確認対象。
  [src/app/api/purchase-orders/[id]/send/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/send/route.ts)
  発注元側の company 判定に同じ stale session 問題が波及しないか確認対象。
  [src/app/api/purchase-orders/[id]/reject/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/reject/route.ts)
  [src/app/api/purchase-orders/[id]/revert/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/revert/route.ts)
  [src/app/api/purchase-orders/[id]/cancel/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/cancel/route.ts)
  [src/app/api/purchase-orders/[id]/complete/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/complete/route.ts)
  shared helper を使う status route 群。原則無変更でも runtime 影響と回帰確認の対象。
  [src/app/api/purchase-orders/__tests__/status-routes.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/__tests__/status-routes.test.ts)
  stale JWT と最新 DB 値の不一致ケースを追加する主テスト。
- **実装ステップ**:
  1. [status-actions.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/status-actions.ts) の `requirePurchaseOrderUser()` で JWT の `Unauthorized` / `Phone verification required` 判定は現状どおり維持しつつ、`user_id` を使って `users` テーブルから最新 `id/company_id/role` を取得する helper を追加する。users lookup 失敗は no-row を含めて 500 扱いに固定する。
  2. `PurchaseOrderUser = Awaited<ReturnType<typeof getCurrentUser>>` を、JWT の `user_id` / `phone_verified` を保持しつつ DB 最新の `company_id` / `role` を持つ purchase-order 専用型へ置き換える。`ensureTransitionPermission()` / `updatePurchaseOrderStatus()` / `approve` route がこの新型だけを受けるようにし、`approved_by_user_id` が従来どおり `user.user_id` で維持されることをテストで検証する。
  3. [status-routes.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/__tests__/status-routes.test.ts) の Supabase mock を latest-user lookup 前提へ整理し、`users` lookup を table 単位で差し込める fixture か first-call assertion を追加する。単なる global queue の先頭差し込みだけに依存しない形で、既存 route test 全件の query 順序崩れを解消する。
  4. 同テストに success/reject ケースを追加する。少なくとも `approve` で `JWT={company_id: ordering, role: member}` / `DB={company_id: receiving, role: admin}` の 200、`JWT={company_id: receiving, role: admin}` / `DB={company_id: receiving, role: member}` の 403、`JWT.company_id=null` だが `DB.company_id=receiving` の成功、`send` で `JWT.company_id=outsider` だが `DB.company_id=ordering` の 200 と、逆に `DB.company_id=outsider` の 403 を固定する。
  5. 同テストに failure / idempotent contract を追加し、`401 Unauthorized` 維持、users lookup failure=500、DB `company_id=null`=`403 Company membership required`、DB 上で required side 以外へ移っているケース=403、`already sent/approved` 分岐は DB 上の所属が正しければ 200・outsider なら 403 を明示する。
  6. `npm run test -- src/app/api/purchase-orders/__tests__/status-routes.test.ts` を最低ラインの検証コマンドとして実行し、必要なら purchase-order route の関連既存テストまで広げる。
- **リスクとロールバック**:
  共通 helper の変更なので purchase-order status action 全体に影響する。route 個別ロジックへ手を入れず helper に閉じ込めることで影響面を限定する。
  latest-user lookup 失敗時の扱いを誤ると既存の `401/403/500` 契約が崩れる可能性があるため、users lookup failure は一律 500 に固定し、role/company 判定だけを DB 化する。
  ロールバックは [status-actions.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/status-actions.ts) と [status-routes.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/__tests__/status-routes.test.ts) を戻し、型互換のため route file を触った場合は `approve/send/reject/revert/cancel/complete` の status route 全体を rollback 対象に含める。migration や UI ロールバックは不要。
- **テスト計画**:
  `POST /api/purchase-orders/[id]/approve`: `JWT={ordering/member}` でも `DB={receiving/admin}` なら 200、`JWT={receiving/admin}` でも `DB={receiving/member}` なら 403。
  `POST /api/purchase-orders/[id]/approve`: `JWT.company_id=null` または旧所属でも `DB.company_id=receiving` なら成功し、DB で required side 以外なら 403。
  `POST /api/purchase-orders/[id]/approve`: update payload の `approved_by_user_id` が従来どおり `user.user_id` 由来であること。
  `POST /api/purchase-orders/[id]/send`: `JWT.company_id` と `DB.company_id` がずれる stale session でも、DB が ordering side なら成功し、DB が outsider なら 403。
  `POST /api/purchase-orders/[id]/send`: `already sent` 分岐で、DB ordering は 200、DB outsider は 403 を維持すること。
  helper 回帰: `401 Unauthorized`、users lookup failure=500、DB `company_id=null`=`403 Company membership required`。
  既存正常系: `send`, `approve`, `reject`, `revert`, `cancel`, `complete` の既存 route test が、latest-user lookup を挟んだ後も通ること。
- **未決事項**:
  purchase-order の詳細/一覧 GET API まで DB-backed user へ統一するかは今回のスコープ外。status action 修正後に同種の stale session 問題が残る場合は別タスク化する。
  purchase-order 以外の権限制御 helper も同様に DB 正本へ寄せるかは、再発箇所の有無を見て別途横断整理する。
