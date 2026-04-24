### 案件添付ファイルの下書き案内文言を明確化
- **背景/目的**:
  取引先から、案件作成フォームの添付ファイル案内文言 `添付ファイルを使う場合は、先に下書き案件を作成してからアップロードします。` が意味不明で、何を押せば何が起きるのか分かりにくいと指摘された。挙動は現行の `draft-first` を維持しつつ、文言とCTAを「下書き保存後に添付できる」ことが即座に伝わるものへ直す。
- **非ゴール**:
  添付フロー自体の仕様変更、下書き不要化、添付APIの変更、バリデーション変更は行わない。
- **関連する過去plan**:
  [2026-04-04_project-attachment.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_project-attachment.md)
  draft-first 添付仕様の元プラン。
- **前提条件・制約**:
  現行仕様では案件IDがないと添付アップロードできないため、create画面では `ensureDraftForAttachments()` による下書き作成が必須。
  案内文は create モードかつ `draftProjectId` 未生成時にのみ出る。編集画面や公開案件の再審査フローには影響させない。
- **設計方針**:
  案内コピーを `添付ファイルは、いったん案件を下書き保存すると追加できます。` に変更する。
  CTA は `下書き保存して添付を追加` に変更し、押下時の挙動はそのまま `ensureDraftForAttachments()` を呼ぶ。
  補足文は追加せず、1行コピー + 1ボタンで理解できる状態にする。
- **影響範囲**:
  [src/components/projects/ProjectForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/projects/ProjectForm.tsx)
  create モード時の添付案内 copy / button label。
  [src/__tests__/unit/components/projects/ProjectForm.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/unit/components/projects/ProjectForm.test.tsx)
  create モードの文言 regression。
- **実装ステップ**:
  1. `ProjectForm.tsx` の create モード添付案内ブロックだけを変更し、コピーを `添付ファイルは、いったん案件を下書き保存すると追加できます。` に差し替える。
  2. 同ブロックのボタンラベルを `下書き保存して添付を追加` に変更する。
  3. `ProjectForm` unit test に create モードで新しいコピーとボタン文言が出る assertion を追加する。
  4. 既存の edit モード / published edit モードの表示に影響がないことを既存 test で確認する。
- **リスクとロールバック**:
  copy-only なのでリスクは低い。誤って edit モードの文言まで変えると再審査フローの説明が崩れるため、create モード条件内のブロックだけに限定する。
  ロールバックは文言差し戻しだけで済む。
- **テスト計画**:
  `src/__tests__/unit/components/projects/ProjectForm.test.tsx`
  - create モードで新しい案内コピーとボタンラベルが表示されること
  - edit モードでは当該ブロックが出ないこと
- **未決事項**:
  なし。copy-only task としてそのまま実装に入れる。
