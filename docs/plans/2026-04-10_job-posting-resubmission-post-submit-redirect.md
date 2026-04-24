### 求人編集で再審査提出後に画面遷移せず編集不可表示になる不具合修正
- **背景/目的**:
  公開中求人の編集で `保存して再審査へ` の後に `審査に提出` を押すと、求人自体は審査中へ戻っているのに edit 画面へ居残り、`この求人は編集できません。` を見せてしまう。案件側と同じく、再審査提出後は stale な編集画面から離脱させ、提出完了を明示する。
- **非ゴール**:
  画像必須仕様、structured salary、求人 validation、通知文言、管理画面側の求人審査フロー変更はやらない。
- **関連する過去plan**:
  [2026-04-06_published-projects-job-postings-resubmission.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-06_published-projects-job-postings-resubmission.md)
  公開中求人の再審査フロー本体。
- **前提条件・制約**:
  着地先は自社求人 detail (`/job-postings/{id}`) に固定する。
  success 表示は query param `notice=resubmitted` の一回読みで統一する。
  既存の画像必須・給与 validation は一切変えない。
- **設計方針**:
  `JobPostingForm` の published resubmit submit handler は update 成功後に `router.replace(`/job-postings/${id}?notice=resubmitted`)` へ遷移させる。
  自社求人 detail page 側で success banner を表示し、編集画面上ではこれまで通り審査中求人は弾く。
  案件側 task と UX を揃え、利用者から見て「提出したら詳細に戻る」挙動へ統一する。
- **影響範囲**:
  [src/components/job-postings/JobPostingForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/job-postings/JobPostingForm.tsx)
  [src/app/job-postings/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/job-postings/%5Bid%5D/page.tsx)
  [src/__tests__/unit/components/job-postings/JobPostingForm.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/unit/components/job-postings/JobPostingForm.test.tsx)
  [src/__tests__/unit/job-postings/job-posting-detail-page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/unit/job-postings/job-posting-detail-page.test.tsx)
- **実装ステップ**:
  1. `JobPostingForm` の published resubmit 成功後 redirect を `/job-postings/{id}?notice=resubmitted` に固定する。
  2. 既存の form success state に依存せず、detail page 再描画で最新 status を見るようにする。
  3. 自社求人 detail page に `notice=resubmitted` success banner を追加する。
  4. stale edit page に残って `この求人は編集できません。` が出るケースを test で固定し、redirect で解消する。
  5. draft submit / published close / image validation など他フローが壊れていないことを regression する。
- **リスクとロールバック**:
  求人 detail page が under_review を扱えない場合だけ 404/redirect の危険がある。実装前に current behavior を test で抑える。
  ロールバックは `JobPostingForm` redirect と detail banner を戻せばよい。DB 変更は不要。
- **テスト計画**:
  再審査 submit 後に `/job-postings/{id}?notice=resubmitted` へ redirect すること。
  直後に `この求人は編集できません。` が edit 画面で出ないこと。
  detail page が success banner を 1 回だけ表示すること。
- **未決事項**:
  なし。案件側と同じ `notice=resubmitted` 契約で固定する。
