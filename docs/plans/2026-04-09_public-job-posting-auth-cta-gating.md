### 公開求人詳細でログイン済みユーザーに会員登録CTAを出さない
- **背景/目的**:
  取引先から、公開求人詳細でログイン済みユーザーにも `無料で会員登録 / ログイン` のCTAブロックが出るのは不自然だと指摘された。未ログインユーザー向け導線は維持しつつ、ログイン済みユーザーにはこのポップ相当のCTAを非表示にする。
- **非ゴール**:
  公開求人詳細のアクセス制御変更、応募導線追加、会員登録導線文言の全面見直しは行わない。
- **関連する過去plan**:
  [2026-04-07_job-posting-description-ai-draft.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-07_job-posting-description-ai-draft.md)
  公開求人詳細の最新表示系 plan。
- **前提条件・制約**:
  公開求人詳細は未登録でも閲覧可能なまま維持する。
  ログイン状態判定は server component 側で行い、client hydration mismatch を持ち込まない。
  ログイン済みでも企業未所属 / 未完了 registration を理由に CTA を出し分ける要件は今回ない。まずは `セッションありなら非表示` に固定する。
- **設計方針**:
  public job detail page で現在の user/session を取得し、`JobPostingPageContent` へ `showAuthCta` boolean を渡す。
  `showAuthCta` が `false` の時は、現行の会員登録CTAブロック全体を render しない。
  未ログイン時の CTA 文言・リンク先は現状維持。
- **影響範囲**:
  [src/app/(public)/jobs/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(public)/jobs/[id]/page.tsx)
  または公開求人詳細 page 相当の server component。
  [src/components/public/JobPostingPageContent.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/JobPostingPageContent.tsx)
  CTA ブロックの条件 render。
  新規 test:
  [src/components/public/JobPostingPageContent.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/JobPostingPageContent.test.tsx)
  または page unit test。
- **実装ステップ**:
  1. 公開求人詳細 page で現在の user/session を取得し、`showAuthCta = !user` を決める。
  2. `JobPostingPageContent` props に `showAuthCta: boolean` を追加する。
  3. `JobPostingPageContent.tsx` の CTA ブロックを `showAuthCta` 条件下へ移す。
  4. 未ログイン時は従来どおり `無料で会員登録 / ログイン` が出ること、ログイン済み時は CTA ブロックが消えることを test で固定する。
- **リスクとロールバック**:
  公開求人詳細 page が現在 session を読んでいない場合、server 側 import を誤ると static optimization を崩す可能性がある。job detail page にだけ限定して判定を追加する。
  ロールバックは prop と条件 render を戻せばよい。
- **テスト計画**:
  `JobPostingPageContent` の表示 test を追加し、
  - `showAuthCta=true` で CTA が見える
  - `showAuthCta=false` で CTA が見えない
  を固定する。
  必要なら page test で `user あり/なし` をモックする。
- **未決事項**:
  なし。ログイン済みなら非表示、未ログインなら表示、で仕様固定する。
