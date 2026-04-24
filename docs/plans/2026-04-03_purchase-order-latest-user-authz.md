### 発注書承認APIの最新権限参照修正
- **背景/目的**:
  発注書詳細画面は `/api/users/me` 経由で `users` テーブルの最新 `company_id` / `role` を見て `sent + 受注側企業 + admin` のときに承認ボタンを表示している。一方、発注書ステータス変更 API は `getCurrentUser()` の JWT スナップショットだけで権限判定しているため、企業参加後や権限変更後の stale session で UI と API の判定が食い違い `Forbidden` になる。発注書の status action でも DB の最新 `users` を参照して認可し、画面と API の整合を回復する。
- **非ゴール**:
  JWT/session 基盤の全面改修、`/api/users/me` の仕様変更、発注書 UI 文言変更、購買フロー以外の権限判定統一、強制ログアウトや自動セッション再発行の導入は今回やらない。
- **関連する過去plan**:
  [2026-03-13_task11-user-invitation-permissions.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-13_task11-user-invitation-permissions.md)
  `admin` 操作は JWT ではなく DB の最新 `role/company_id` を再取得して検証する、という既存原則の流用元。
  [2026-03-17_task53-5_ui.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task53-5_ui.md)
  発注書詳細画面とステータス別アクションの UI 契約元。`sent + 受注先管理者` の承認導線を前提にしている。
- **前提条件・制約**:
  `src/lib/purchase-orders/status-actions.ts` を経由する status action route の責務を崩さない。
  認証の入口は引き続き JWT cookie 検証を使うが、認可に使う `company_id` / `role` / `phone_verified` は DB 最新値へ寄せる。
  影響範囲は発注書 status action に限定し、他ドメインの helper へ不用意に汎化しない。
  stale JWT で `member -> admin` に昇格したケースだけでなく、`admin -> member` 降格や会社除外後の旧 JWT も拒否できる状態を担保する。
- **設計方針**:
  `requirePurchaseOrderUser()` を JWT payload そのまま返す helper ではなく、JWT の `user_id` を起点に `users` テーブルから最新 `id, company_id, role, phone_verified` を取得する resolver に置き換える。JWT は未認証判定と `user_id` / provider 情報の保持にだけ使い、認可の source of truth は DB に一本化する。返却 shape は route 側の既存利用箇所と互換に保ち、少なくとも `approve` route の `approved_by_user_id: user.user_id` を壊さないよう `id -> user_id` の alias も含める。
  `ensureTransitionPermission()` の state machine ベース判定は維持し、比較対象の user だけを DB 最新値へ差し替える。これにより `approve/reject/complete/cancel/send/revert` の全 route で同じ修正効果を得る。
  helper 名は `status-actions.ts` 内で閉じたまま更新し、`companies/members.ts` の `requireCompanyAdminFromDb()` をそのまま流用しない。発注書は admin 必須でない遷移 (`send`, `revert`) も持つため、`company_id` と `phone_verified` まで含めた purchase-order 専用 resolver の方が責務が明確。
  DB ユーザーが消えている、`company_id` が外れている、`phone_verified=false` になっている場合のレスポンスは現状契約に寄せ、`401 Unauthorized` / `403 Phone verification required` / `403 Company membership required` を維持する。
- **影響範囲**:
  [src/lib/purchase-orders/status-actions.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/status-actions.ts)
  発注書ステータス変更の共通認証・認可 helper。
  [src/app/api/purchase-orders/[id]/approve/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/approve/route.ts)
  [src/app/api/purchase-orders/[id]/reject/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/reject/route.ts)
  [src/app/api/purchase-orders/[id]/send/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/send/route.ts)
  [src/app/api/purchase-orders/[id]/revert/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/revert/route.ts)
  [src/app/api/purchase-orders/[id]/cancel/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/cancel/route.ts)
  [src/app/api/purchase-orders/[id]/complete/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/complete/route.ts)
  [src/app/api/purchase-orders/__tests__/status-routes.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/__tests__/status-routes.test.ts)
- **実装ステップ**:
  1. `status-actions.ts` に latest-user resolver を追加し、JWT 検証後に `users` テーブルから `id, company_id, role, phone_verified` を取得して返す。既存の `requirePurchaseOrderUser()` はこの resolver を使う形へ差し替え、返り値は `user.user_id` 参照を維持できる互換 shape にする。
  2. `ensureTransitionPermission()` が受け取る user 型を DB 最新値ベースに合わせ、`company_id` と `role` 比較が stale JWT に依存しないことをコード上で明確にする。必要なら型 alias を `PurchaseOrderAuthorizedUser` に分離する。
  3. `approve` を基準に、`reject/send/revert/cancel/complete` の各 route が新 helper だけで同じ認可結果になることを確認し、route 側の変更は最小限に留める。
  4. `status-routes.test.ts` を更新し、少なくとも以下を追加する: `JWT=member だが DB=receiving admin` の承認成功、`JWT=admin だが DB=member` の承認拒否、`JWT に旧 company_id が残るが DB では除外済み` の送信または取消拒否、latest-user lookup 自体が失敗した場合の 500。
  5. 既存テストの Supabase mock シーケンスを latest-user lookup 分だけ調整し、既存ケースが helper の DB lookup 増加で壊れないようにする。
  6. `npm run test -- src/app/api/purchase-orders/__tests__/status-routes.test.ts` を最低ラインの検証コマンドとして回し、必要なら関連する purchase-order route test まで拡張する。
- **リスクとロールバック**:
  status action 全 route が共通 helper に依存しているため、DB lookup の追加で既存遷移すべてに影響する。helper の責務を増やしすぎず、route ごとの状態遷移ロジックには手を入れないことでリスクを抑える。
  DB fetch 失敗時の扱いを誤ると 401/403/500 の契約が変わる可能性がある。現行エラーメッセージを維持し、未知の DB エラーだけ 500 に寄せる。
  ロールバックは `status-actions.ts` の resolver 差し替えと `status-routes.test.ts` の追加ケースを戻せば足り、DB migration や UI 差分は発生しない。
- **テスト計画**:
  `POST /api/purchase-orders/[id]/approve`: stale JWT でも DB 最新が受注側 admin なら 200、DB 最新が member なら 403。
  `POST /api/purchase-orders/[id]/send` または `cancel`: JWT の `company_id` が旧値でも DB 最新で所属が外れていれば 403。
  既存正常系: `send`, `approve`, `reject`, `revert`, `cancel`, `complete` の既存ケースが通ること。
  helper 回帰: DB user 不在、`phone_verified=false`、`company_id=null` の各ケースで現行どおりの拒否レスポンスになること。
  helper 異常系: latest-user lookup の DB error を 500 として返し、認可前に silent fallback しないこと。
- **未決事項**:
  `GET /api/purchase-orders/[id]` や一覧 API まで DB 最新 user 参照へ揃えるかは今回のスコープ外。status action 修正後に同種の stale session 問題が残るかを見て別タスク化する。
  `requirePurchaseOrderUser()` を purchase-order 専用 helper のまま維持するか、他ドメインでも再利用できる DB-backed auth helper へ抽出するかは、2件目の再利用需要が出てから判断する。
