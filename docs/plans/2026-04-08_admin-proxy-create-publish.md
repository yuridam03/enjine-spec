### 管理画面から案件・求人を代行作成し公開状態で作成可能にする
- **背景/目的**:
  取引先要望は「管理画面から案件/求人を代行作成し、そのまま公開状態でも作れるようにしたい」というものだが、現行の create route は一般企業向けで `company_id=current user.company_id` 固定、status も `draft/under_review` に制限されている。影響が広いため、この task は admin proxy create の parent plan とし、**案件** と **求人** を分けて実装する。
- **非ゴール**:
  既存 self-service create flow の廃止、企業側権限緩和、公開後自動通知の全面見直し、代理作成の bulk import はやらない。
- **関連する過去plan**:
  [2026-04-04_project-attachment.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_project-attachment.md)
  project create/update の現行 schema。
  [2026-04-04_job-posting-image-required.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_job-posting-image-required.md)
  job posting create/update の現行制約。
- **前提条件・制約**:
  admin-only create とし、`getCurrentAdmin()` を通過した users だけが使える。
  status は admin create に限り `draft | under_review | published` を許可する。
  監査ログは新 DB table を増やさず、既存 admin action と同じ structured `console.log('[ADMIN_ACTION] ...')` で残す。
  実装対象が案件/求人で明確に分かれるため、子 plan 2 本に分割する。
- **設計方針**:
  admin create 用の API/ページを一般 create と分ける。既存 route の条件分岐でねじ込まない。
  target company は admin UI で検索選択し、その company の behalf で project/job posting row を作る。
  `published` 指定時は通常審査を飛ばすが、created row に `published_at` 等の既存 publish side effect を欠かさない。
  子 plan は次の 2 本に分ける。
  [2026-04-08_admin-proxy-create-project-publish.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-proxy-create-project-publish.md)
  案件の代理作成と即公開。
  [2026-04-08_admin-proxy-create-job-posting-publish.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-proxy-create-job-posting-publish.md)
  求人の代理作成と即公開。
- **影響範囲**:
  [src/app/admin/projects](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/projects)
  [src/app/admin/job-postings](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/job-postings)
  [src/app/api/admin/projects](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/projects)
  [src/app/api/admin/job-postings](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/job-postings)
- **実装ステップ**:
  1. `admin-proxy-create-project-publish` child で project admin create page/API を追加する。
  2. `admin-proxy-create-job-posting-publish` child で job posting admin create page/API を追加する。
  3. どちらも target company selection, published create, audit log, route test を持たせる。
  4. child 完了後、admin list page へ `代理作成` CTA を追加する。
- **リスクとロールバック**:
  一般 create route を分岐で拡張すると権限事故になる。admin 専用 route を新設することで隔離する。
  ロールバックは admin-only page/API を落とすだけで self-service flow に影響しない。
- **テスト計画**:
  parent 完了条件は 2 子 plan が implementation-ready であること。
  admin 以外が admin create route を叩けないこと。
- **未決事項**:
  なし。実装は child plan 単位で進める前提で固定してよい。
