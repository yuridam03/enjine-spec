### 管理画面から案件を代行作成し公開状態で作成可能にする
- **背景/目的**:
  現在 `POST /api/projects` は current company 固定かつ `draft/under_review` のみ許可しているため、admin が取引先の behalf で案件を直接公開することはできない。admin 専用 create flow を追加し、管理画面から案件を代理作成できるようにする。
- **非ゴール**:
  企業向け案件作成 UI の置換、既存 approval route の撤去、公開後の自動マッチングはやらない。
- **関連する過去plan**:
  [2026-04-08_admin-proxy-create-publish.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-proxy-create-publish.md)
  parent plan。
- **前提条件・制約**:
  target company は `status='active'` の company に限定する。
  admin create で許可する status は `draft | under_review | published`。
  `published` で作る場合、`published_at` と公開 feed 露出条件は通常承認後と同じ整合を満たす。
- **設計方針**:
  `GET/POST /api/admin/projects/create` ではなく REST 一貫性を優先し、`POST /api/admin/projects` を create に拡張する。
  UI は `/admin/projects/new` を追加し、既存 `ProjectForm` を admin wrapper で再利用する。
  payload に `companyId` と `status` を明示で持たせ、server で admin only validation を行う。
  created row の `created_by_user_id` は acting admin user id を入れ、company ownership は target company にする。
- **影響範囲**:
  [src/app/admin/projects/new/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/projects/new/page.tsx)
  admin create page 新設。
  [src/app/api/admin/projects/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/projects/route.ts)
  POST create 追加。
  [src/components/projects/ProjectForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/projects/ProjectForm.tsx)
  admin wrapper で再利用するため必要なら props 拡張。
  [src/lib/projects/validation.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/projects/validation.ts)
  admin create 用 status/company validation。
  admin projects route/page test。
- **実装ステップ**:
  1. `/admin/projects/new` page を追加し、target company selector + status selector + `ProjectForm` を表示する。
  2. `POST /api/admin/projects` を追加し、admin auth, target company active check, payload validation, `published` 許可を実装する。
  3. `published` 作成時は `published_at=now()` 相当の既存公開前提をセットし、`[ADMIN_ACTION]` log を残す。
  4. admin list page に `代理作成` CTA を追加する。
  5. route/component test で admin-only, company selection, published create を固定する。
- **リスクとロールバック**:
  企業向け route へ影響を混ぜると権限事故になる。admin route 新設で隔離する。
  ロールバックは admin page/API を戻すだけ。
- **テスト計画**:
  admin が target company を指定して draft/under_review/published を作成できること。
  非 admin は 401/403 になること。
  published 作成時に公開一覧へ現れる条件を満たすこと。
- **未決事項**:
  なし。target company active 前提・published 許可で固定してよい。
