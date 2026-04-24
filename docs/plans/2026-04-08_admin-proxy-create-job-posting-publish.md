### 管理画面から求人を代行作成し公開状態で作成可能にする
- **背景/目的**:
  現在 `POST /api/job-postings` は current company 固定・`draft/under_review` 限定で、admin が求人を直接公開作成する導線がない。取引先運用上、管理画面から代理作成して即公開できる admin 専用フローを足す。
- **非ゴール**:
  企業向け求人フォームの撤去、既存審査通知の全面変更、LINE/メール通知追加はやらない。
- **関連する過去plan**:
  [2026-04-08_admin-proxy-create-publish.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-proxy-create-publish.md)
  parent plan。
  [2026-04-04_job-posting-image-required.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_job-posting-image-required.md)
  求人 create の current validation。
- **前提条件・制約**:
  target company は `status='active'` に限定する。
  admin create で許可する status は `draft | under_review | published`。
  画像必須ルールは published/under_review 作成時にも維持する。
- **設計方針**:
  `/admin/job-postings/new` page と `POST /api/admin/job-postings` を新設し、既存 `JobPostingForm` を admin wrapper で再利用する。
  payload に `companyId` と `status` を持たせ、server で admin only validation を追加する。
  `published` 指定時は通常 approve 後と同じ公開 side effect (`published_at`, status) を set し、審査通知は送らない。
  structured salary / imageUrls / businessContents など現行 schema をそのまま使う。
- **影響範囲**:
  [src/app/admin/job-postings/new/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/job-postings/new/page.tsx)
  admin create page 新設。
  [src/app/api/admin/job-postings/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/job-postings/route.ts)
  POST create 追加。
  [src/components/job-postings/JobPostingForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/job-postings/JobPostingForm.tsx)
  admin wrapper 再利用向け props 拡張。
  [src/lib/job-postings/validation.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/job-postings/validation.ts)
  admin create 用 validation 分岐。
  admin job posting page/route tests。
- **実装ステップ**:
  1. `/admin/job-postings/new` page を追加し、target company selector + status selector + `JobPostingForm` を表示する。
  2. `POST /api/admin/job-postings` を追加し、admin auth, target company active check, current validation reuse, published create を実装する。
  3. `published` 作成時は `published_at` を設定し、審査通知ではなく `[ADMIN_ACTION]` log のみ残す。
  4. admin job posting list に `代理作成` CTA を追加する。
  5. route/component test で published create, image required, non-admin deny を固定する。
- **リスクとロールバック**:
  公開状態作成が通常審査と混線すると運用が壊れる。admin-only route と log を分ける。
  ロールバックは admin page/API を戻すだけ。
- **テスト計画**:
  admin が target company を指定して job posting を published で作成できること。
  image 必須や salary validation が admin flow でも維持されること。
  非 admin が route を叩くと拒否されること。
- **未決事項**:
  なし。published create は admin-only 特権として固定する。
