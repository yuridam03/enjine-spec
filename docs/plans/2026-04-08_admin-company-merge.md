### 管理画面で会社統合を可能にする
- **背景/目的**:
  取引先要望は「管理画面上のみで会社統合」を行いたいというものだが、`companies` は `users/projects/job_postings/applications/purchase_orders/chat_rooms/invoices/reviews/referrals/company_badges` など多数の外部キーにぶら下がっている。雑に UI から company_id を書き換えると他テーブルとの整合が壊れるため、今回の task は「canonical company を選んで source company を管理画面から安全に統合する」ための parent plan とし、**DB 再配線** と **管理 UI / API** を分離して実装する。
- **非ゴール**:
  自動重複検出、バッチ統合、複数会社同時 merge、source company の物理削除、結合後の請求/通知の完全再計算はやらない。
- **関連する過去plan**:
  [2026-04-04_company-extra-fields.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_company-extra-fields.md)
  companies 周辺の最新 schema 前提。
  [2026-04-07_company-profile-revision-resubmission.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-07_company-profile-revision-resubmission.md)
  company profile revision の運用前提。merge 対象に pending revision がある時の扱いをここへ揃える。
- **前提条件・制約**:
  会社統合は admin 権限専用に限定し、一般企業 UI には露出しない。
  `companies.status` に `merged` enum はないため、source company は `status='suspended'` を維持しつつ `merged_into_company_id`, `merged_at`, `merged_by_user_id`, `merge_note` を追加して休眠化する。
  1 回の merge で **source 1 件 -> target 1 件** のみ許可する。target を source に戻す undo は DB レベルでは持たず、rollback は backup と手順化で対応する。
  影響範囲が広く 7 ファイルを超えるため、この parent plan にぶら下がる子 plan 2 本へ分割する。
- **設計方針**:
  統合の source of truth は SQL RPC `merge_companies(...)` に寄せる。複数テーブル更新・配列書換え・重複排除を API route ではなく DB transaction 内で完結させる。
  admin UI は `source company detail` から target company を検索・選択し、確認文と理由入力のうえで `POST /api/admin/companies/[id]/merge` を叩く薄い層に留める。
  source company にぶら下がる unique 制約衝突（例: `company_badges(company_id, badge_type)`）は target 優先で de-duplicate する。
  実装は次の子 plan に分割する。
  [2026-04-08_admin-company-merge-db-rpc.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-company-merge-db-rpc.md)
  DB migration / RPC / 統合ログ / FK 再配線。
  [2026-04-08_admin-company-merge-admin-ui.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-company-merge-admin-ui.md)
  admin 詳細画面・API route・検索 UI・回帰テスト。
- **影響範囲**:
  [supabase/migrations](/Users/uenoyama/claude_projects/enjine_app/supabase/migrations)
  merge metadata / audit / RPC 追加。
  [src/app/admin/companies/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/companies/[id]/page.tsx)
  merge 操作入口追加。
  [src/app/api/admin/companies](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/companies)
  target search / execute route を追加。
- **実装ステップ**:
  1. 子 plan `admin-company-merge-db-rpc` で merge metadata, audit table, RPC, collision rule, transactional rewiring を実装する。
  2. 子 plan `admin-company-merge-admin-ui` で admin detail UI, target search, confirmation, execute route, route/component test を実装する。
  3. DB child 完了後に UI child を載せ、API route は RPC 戻り値の audit id / canonical company id を返すだけにする。
  4. 運用上は source company detail に merge 結果表示を残し、以降の編集/公開系操作は block する。
- **リスクとロールバック**:
  最大のリスクは FK 再配線漏れで、一覧上は merge 済みに見えて一部機能だけ旧 company_id を参照すること。これを避けるため、子 plan では触るテーブル一覧を固定し、差分テストも table 単位で持つ。
  source company を物理削除しないので、最悪でも `merged_*` metadata と FK を戻せば手動 rollback 可能。自動 undo は持たない。
- **テスト計画**:
  parent plan 自体の完了条件は、2 子 plan がともに実装 ready であること。
  merge 実行後に source company へぶら下がる主要 FK が target へ集約され、source company は `suspended + merged_into_company_id` になること。
- **未決事項**:
  なし。実装は child plan 単位で進める前提で固定してよい。
