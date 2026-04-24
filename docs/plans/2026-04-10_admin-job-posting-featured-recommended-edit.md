### 管理画面で注目求人とおすすめポイントを編集できるようにする
- **背景/目的**:
  管理画面から代行作成した求人について、後から `注目求人` と `おすすめポイント` を編集したいという要望が出ている。現状 schema に該当 field が無く、admin detail/edit でも扱えないため、運営だけが後編集できる最小構成を追加する。
- **非ゴール**:
  公開求人一覧/詳細での見せ方 redesign、ランキングロジック、検索並び替えへの反映、企業側編集権限付与はやらない。
- **関連する過去plan**:
  [2026-04-08_admin-proxy-create-publish.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-proxy-create-publish.md)
  管理画面からの代理作成フロー本体。今回はその follow-up として edit field を増やす。
- **前提条件・制約**:
  既存 `job_postings` schema に `featured` 系 field は無いので migration が必要。
  保存項目は `is_featured boolean default false` と `recommended_points text[] default '{}'` に固定する。
  `recommended_points` は最大 3 件、各 80 文字、空文字は保存しない。
  編集権限は admin のみ。企業側フォームや public API には広げない。
- **設計方針**:
  migration で `job_postings.is_featured` と `job_postings.recommended_points` を追加する。
  admin job-posting detail/edit API に field を通し、admin page 上で toggle + 3 行のポイント入力 UI を追加する。
  既存の admin proxy draft-only update 制約は維持しつつ、この task では **edit 可能にしたい published/under_review も含めるか** を明確に決める必要がある。今回は要望文脈から `管理画面から後編集` を優先し、admin PATCH の status 制約を緩めて `draft / under_review / published` で更新可能にする。
- **影響範囲**:
  [supabase/migrations](/Users/uenoyama/claude_projects/enjine_app/supabase/migrations)
  新規 migration 1 本。
  [src/app/api/admin/job-postings/[id]/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/job-postings/%5Bid%5D/route.ts)
  [src/app/admin/job-postings/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/job-postings/%5Bid%5D/page.tsx)
  admin helper/validation/test 群。
- **実装ステップ**:
  1. migration で `is_featured` と `recommended_points` を追加する。
  2. admin job-posting detail/helper response に 2 field を追加する。
  3. admin page に `注目求人` toggle と `おすすめポイント` 入力 UI を追加する。
  4. admin PATCH route が `draft / under_review / published` を対象にこの 2 field を更新できるようにし、3 件上限・80 文字上限を validation する。
  5. public 面には出さず、admin 編集だけ成立することを test で固定する。
- **リスクとロールバック**:
  published 求人の admin PATCH 制約を広げるので、他 field まで開放するとケツの穴が緩くなる。今回更新可能なのは `is_featured` と `recommended_points` だけに絞る。
  ロールバックは migration revert と admin field 削除でよい。
- **テスト計画**:
  migration 後に row が create/read できること。
  admin detail API が 2 field を返すこと。
  admin から更新成功し、非 admin からは拒否されること。
  `recommended_points` の件数/文字数 validation が効くこと。
- **未決事項**:
  なし。公開面への表示は scope 外、admin-only edit で固定する。
