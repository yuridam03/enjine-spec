### マッチング時の初期チャット参加者を代表者のみにする
- **背景/目的**:
  現行のマッチング承認フローは `approve_application` RPC で chat room を生成し、各社の参加者集合をそのまま膨らませる前提になっている。取引先要望は「代表者のみで room を作り、自社メンバーは後から追加」に寄せたいというものなので、マッチング直後の初期 participant 決定ロジックを代表者限定へ切り替える。
- **非ゴール**:
  チャット参加者 UI の全面 redesign、既存 room の retroactive 修正、代表者判定ルールの再定義、他社メンバー追加権限変更はやらない。
- **関連する過去plan**:
  [2026-04-06_chat-room-participant-removal-own-company-only.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-06_chat-room-participant-removal-own-company-only.md)
  参加者運用の current policy。
  [2026-03-13_task21-messaging.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-13_task21-messaging.md)
  chat room / participants の元設計。
- **前提条件・制約**:
  初期参加者は各 company 1 名ずつ、合計 2 名を基本とする。
  `representative` は first-class field ではないため、優先順位を固定する:
  1. `role='admin'` の active user
  2. 上記が複数なら最も古い `created_at`
  3. admin がいなければ最も古い所属 user
  既存の `POST /api/chat-rooms/[id]/participants` による後追加導線は維持する。
- **設計方針**:
  `approve_application` RPC か、その前段 helper で「company ごとの initial participant user ids」を 1 名ずつ解決し、`chat_rooms.participant_user_ids` と `chat_room_participants` をその集合だけで作る。
  route 層で room 作成後に削るのではなく、最初から最小 participant 集合で作る。
  room 作成直後のレスポンスは維持し、追加 UI は不要。既存 participant add route がそのまま後追加導線になる。
- **影響範囲**:
  [supabase/migrations](/Users/uenoyama/claude_projects/enjine_app/supabase/migrations)
  `approve_application` RPC 定義更新。
  [src/app/api/applications/[id]/approve/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/applications/[id]/approve/route.ts)
  RPC 戻り値の扱いは原則維持、必要なら contact disclosure だけ調整。
  [src/app/api/chat-rooms/[id]/participants/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/chat-rooms/[id]/participants/route.ts)
  後追加導線の regression 確認対象。
  [src/app/api/applications/[id]/__tests__/approve.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/applications/[id]/__tests__/approve.test.ts)
  または既存 approve route test。
- **実装ステップ**:
  1. `approve_application` の SQL を更新し、各 company ごとに代表者 1 名を解決する subquery を追加する。
  2. chat room insert 時の `participant_user_ids` と `chat_room_participants` 作成を、その 2 名だけで行う。
  3. representative 解決失敗時は room 作成を失敗させず、fallback で最古所属 user を使うロジックを SQL に含める。
  4. approve route test を更新し、マッチング成立直後の room participant 数が 2 名であることを固定する。
  5. participant add route の既存テストで、後から自社メンバーを追加できることが維持されるのを確認する。
- **リスクとロールバック**:
  代表者判定が曖昧な company で意図しない user が初期参加者になる可能性がある。だから優先順位を SQL 内で明示し、運用上は後から participant add で補正可能とする。
  ロールバックは RPC 定義を元へ戻すだけで、既存 room には影響しない。
- **テスト計画**:
  マッチング承認後に room participant が各社 1 名ずつで作られること。
  company に admin がいる時は admin が優先されること。
  admin 不在時は最古所属 user が選ばれること。
  後追加 API で自社メンバーを追加できること。
- **未決事項**:
  なし。代表者判定の fallback 順まで固定済みなので、そのまま実装に入れる。
