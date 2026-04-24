### 求人タイトル項目追加とタイトルAI生成・求人一覧表示
- **背景/目的**:
  取引先要望は「タイトル項目追加 + タイトル AI + 一覧表示」だが、repo 実態では `job_postings.title` もフォーム項目も一覧表示も既に存在する。今回の task は schema 追加ではなく、**タイトル AI 生成導線を追加し、既存の title 表示面を regression で固定する** ものとして扱う。
- **非ゴール**:
  `job_postings.title` の DB 変更、既存一覧 UI の全面 redesign、description AI と title AI の統合プロンプト化はやらない。
- **関連する過去plan**:
  [2026-04-07_job-posting-description-ai-draft.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-07_job-posting-description-ai-draft.md)
  仕事内容 AI 下書きの既存設計。今回の title AI は別 route / helper に切り分ける。
- **前提条件・制約**:
  `title` フィールドは既に create/edit form と public/self/admin 一覧に存在するため、新規 migration は行わない。
  AI は title 候補を 1 件だけ返し、自動保存はしない。ユーザーが採用して form field に反映する。
  title AI の入力は少なくとも `companyName`, `jobType`, `businessContents`, `jobInformation`, `description` を使う。
- **設計方針**:
  `src/lib/ai/job-posting-title-draft.ts` と `POST /api/job-postings/ai-title` を新設し、description AI とは別 helper にする。
  `JobPostingForm` の title input 近辺に `AIでタイトル案を作る` ボタンを追加し、生成結果を title field に上書き反映する前に notice を表示する。
  一覧表示は既に存在するので、public list / self list / admin detail の regression test を追加して `title` 表示が主見出しであることを固定する。
- **影響範囲**:
  [src/components/job-postings/JobPostingForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/job-postings/JobPostingForm.tsx)
  AI ボタンと生成結果反映。
  [src/app/api/job-postings/ai-title/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/job-postings/ai-title/route.ts)
  title draft API 新設。
  [src/lib/ai/job-posting-title-draft.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/ai/job-posting-title-draft.ts)
  prompt/helper 新設。
  [src/components/public/JobListCard.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/JobListCard.tsx)
  [src/components/job-postings/JobPostingCard.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/job-postings/JobPostingCard.tsx)
  [src/app/admin/job-postings/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/job-postings/[id]/page.tsx)
  regression test 対象。
- **実装ステップ**:
  1. title AI helper と API route を追加し、max 40 文字程度の日本語タイトルを 1 件生成する。
  2. `JobPostingForm` の title field 近辺に AI ボタンを追加し、必要入力不足時は disabled にする。
  3. 生成成功時は title field を置換し、`AI案を反映しました` notice を出す。description は変更しない。
  4. form test で API success / missing input / error handling を固定する。
  5. public/self/admin surfaces の title 表示 regression test を追加し、今回の task が schema 追加ではなく既存表示維持であることを lock する。
- **リスクとロールバック**:
  title AI が description AI と同じ prompt に混ざると肥大化するため、helper は分離する。
  ロールバックは route/helper/UI ボタンを戻すだけで title schema はそのまま。
- **テスト計画**:
  `POST /api/job-postings/ai-title` が title 候補を返すこと。
  form で AI ボタン押下後に title field が更新されること。
  public/self/admin の代表的な list/detail で title が主見出しとして出ること。
- **未決事項**:
  なし。title は既存 field 利用、今回の実装は AI 生成導線追加で固定する。
