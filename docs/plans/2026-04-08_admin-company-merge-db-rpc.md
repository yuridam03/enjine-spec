### 管理画面で会社統合を可能にする（DB再配線・RPC）
- **背景/目的**:
  company merge の本丸は DB transaction での FK 再配線であり、API / UI 側で個別 update を積むと途中失敗で壊れる。source company を canonical target へ統合する RPC と監査ログを整備し、admin UI から安全に呼べる土台を先に作る。
- **非ゴール**:
  admin UI、target company 検索 UI、merge ボタン表示はこの子 plan ではやらない。
- **関連する過去plan**:
  [2026-04-08_admin-company-merge.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-company-merge.md)
  親 plan。統合ルールと責務分割の source of truth。
- **前提条件・制約**:
  merge 実行 actor は admin user に限定し、RPC は service role 経由でのみ呼ぶ。
  source と target は別 company であること、両方存在すること、source に pending な company profile revision がある場合は 409 相当で拒否する。
  衝突時は target 優先とし、source 側の重複 row は delete または skip する。
- **設計方針**:
  migration で `companies.merged_into_company_id`, `merged_at`, `merged_by_user_id`, `merge_note` を追加し、`company_merge_audits` テーブルを新設する。
  RPC `merge_companies(p_source_company_id, p_target_company_id, p_actor_user_id, p_reason)` を追加し、以下の table を transaction 内で再配線する。
  - `users.company_id`
  - `projects.company_id`
  - `job_postings.company_id`
  - `applications.applicant_company_id`
  - `purchase_orders.ordering_company_id`
  - `purchase_orders.receiving_company_id`
  - `invoices.company_id`, `invoices.client_company_id`
  - `referrals.referrer_company_id`, `referrals.referred_company_id`
  - `reviews.reviewer_company_id`, `reviews.target_company_id`
  - `anti_social_checks.company_id`
  - `company_badges.company_id`
  - `badge_applications.company_id`
  - `company_profile_revisions.company_id`
  - `chat_rooms.company_ids` 配列
  `company_badges` のような unique 制約衝突は target 既存 row を残し、source row を削除する。
- **影響範囲**:
  [supabase/migrations](/Users/uenoyama/claude_projects/enjine_app/supabase/migrations)
  merge metadata / audit / RPC。
  [src/types/database.ts](/Users/uenoyama/claude_projects/enjine_app/src/types/database.ts)
  型 regenerate か、暫定で `CallableFunction` cast が必要になる。
  [src/__tests__/integration/admin/companies](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/integration/admin/companies)
  RPC 周辺の integration 追加先。
- **実装ステップ**:
  1. migration で `companies` に merge metadata を追加し、`company_merge_audits` を新設する。
  2. 同 migration で `merge_companies(...)` RPC を追加し、主要 FK と `chat_rooms.company_ids` を transaction で target へ寄せる。
  3. pending `company_profile_revisions` が source にある場合は RPC 先頭で reject し、audit row も作らない。
  4. source company を `status='suspended'` + `merged_*` 更新し、以後の編集対象外にする。
  5. integration test を追加し、主要 FK の集約、duplicate badge 解消、same-company merge reject、pending revision reject を固定する。
  6. 必要なら `src/types/database.ts` を更新し、RPC 返り値の audit id / target id を route 側で型安全に受ける。
- **リスクとロールバック**:
  影響テーブルが多く、特に `chat_rooms.company_ids` の配列書換え漏れが起きやすい。テーブル一覧は migration コメントにも明記して diff 漏れを防ぐ。
  ロールバックは audit row を基点に SQL backup から戻す。自動 undo は持たない。
- **テスト計画**:
  merge 後に source company 参照が主要テーブルから消えること。
  `chat_rooms.company_ids` が target を含む集合へ更新されること。
  pending revision / invalid pair / same id で失敗すること。
- **未決事項**:
  なし。統合対象テーブルと collision rule は上記で固定する。
