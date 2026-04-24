### 案件編集で再審査提出後に画面遷移せず編集不可表示になる不具合修正
- **背景/目的**:
  公開中の案件を編集して `保存して再審査へ` を実行した後、`審査に提出` を押すと案件自体は `under_review` へ遷移済みなのに、ブラウザが編集画面へ残り続けて `この案件は編集できません。` を出してしまう。今回のタスクでは、再審査提出完了後に stale な編集画面へ留まらないようにし、提出完了を detail 側で確認できる導線へ統一する。
- **非ゴール**:
  再審査の審査基準変更、案件一覧フィルタ追加、published 以外の draft/closed フロー変更、通知文言の刷新はやらない。
- **関連する過去plan**:
  [2026-04-06_published-projects-job-postings-resubmission.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-06_published-projects-job-postings-resubmission.md)
  公開中案件を編集して再審査へ戻す元仕様。
- **前提条件・制約**:
  `ProjectForm` の published resubmit 導線はすでに存在するため、新規 route は増やさず redirect と success notice のみ整理する。
  提出後の着地先は自社案件 detail (`/projects/{id}`) に固定する。案件一覧への遷移は採用しない。
  success notice は query param `notice=resubmitted` を一度だけ読む。状態そのものは server response を source of truth とし、local state で under_review を捏造しない。
- **設計方針**:
  `ProjectForm` の published resubmit submit handler は update 成功後に `router.replace(`/projects/${id}?notice=resubmitted`)` へ寄せ、`router.refresh()` だけで画面に残る挙動を廃止する。
  自社案件 detail page 側で `searchParams.notice === 'resubmitted'` を検知し、`再審査へ提出しました` の success banner を描画する。
  edit page 側の `この案件は編集できません。` ガードはそのまま維持し、stale client state を消すことで二重表示を回避する。
- **影響範囲**:
  [src/components/projects/ProjectForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/projects/ProjectForm.tsx)
  published resubmit 完了後の redirect。
  [src/app/projects/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/projects/%5Bid%5D/page.tsx)
  success notice query の受け取り。
  [src/__tests__/unit/components/projects/ProjectForm.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/unit/components/projects/ProjectForm.test.tsx)
  [src/__tests__/unit/projects/project-detail-page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/unit/projects/project-detail-page.test.tsx)
  submit 後 redirect / banner の回帰。
- **実装ステップ**:
  1. `ProjectForm` の published resubmit submit handler を特定し、提出成功後の着地先を `/projects/{id}?notice=resubmitted` に固定する。
  2. 既存の `router.refresh()` のみで完了扱いしている処理を 제거し、detail page へ移った後に server state を再取得させる。
  3. 自社案件 detail page に `notice=resubmitted` 用の success banner を追加し、他 notice 値では何も出さない。
  4. edit page に残ったまま `この案件は編集できません。` が表示される現象を再現テストで固定し、redirect により解消する。
  5. 既存 draft submit / close / reject など別フローに影響がないことを regression test で確認する。
- **リスクとロールバック**:
  redirect 先を detail に固定するため、もし自社案件 detail page が under_review 案件を表示できない場合は逆に 404 化するリスクがある。実装前に `/projects/[id]` が under_review を返す前提を test で固定する。
  ロールバックは `ProjectForm` の redirect と detail banner を元に戻すだけでよく、DB 変更はない。
- **テスト計画**:
  `ProjectForm` の published resubmit 成功時に `/projects/{id}?notice=resubmitted` へ redirect されること。
  redirect 後に `この案件は編集できません。` が表示されないこと。
  detail page が `notice=resubmitted` で success banner を 1 回だけ出すこと。
- **未決事項**:
  なし。着地先は detail page 固定、notice key は `resubmitted`、success 文言は `再審査へ提出しました` で着手してよい。
