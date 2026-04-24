### 求人作成時に会社情報の事業情報を自動参照表示
- **背景/目的**:
  取引先要望は「求人作成時の事業情報を会社情報から自動参照表示」だが、company 側に `事業情報` 単一フィールドは存在せず、近い情報は `businessCategoryLarge/SmallCodes`, `specialties`, `strengths` に分散している。今回のタスクでは、求人フォームの `businessContents` を company 情報から一方向に導出して prefill し、入力負荷を下げる。
- **非ゴール**:
  company schema に新しい `事業情報` カラムを足すこと、求人作成後の live sync、company 情報の自動更新追従、AI 生成はやらない。
- **関連する過去plan**:
  [2026-04-04_business-category-field.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_business-category-field.md)
  対応業種フィールドの source。
  [2026-04-07_job-posting-description-ai-draft.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-07_job-posting-description-ai-draft.md)
  求人本文 AI 下書きが `businessContents` を参照する前提。
- **前提条件・制約**:
  `businessContents` は求人ごとの編集可能フィールドとして残す。
  自動参照は create mode の初期値だけに限定し、ユーザーが 1 文字でも編集した後は company 情報で上書きしない。
  導出元は company の `対応業種ラベル`, `specialties`, `strengths` とし、空値は省略する。
  edit mode は既存求人本文を優先し、自動上書きしない。
- **設計方針**:
  `src/lib/job-postings/company-business-summary.ts` を新設し、company response から短い事業要約文を組み立てる pure helper を持つ。
  `JobPostingForm` の create mode 初期化時、`initialData` がなく `businessContents` が空なら、その helper で導いた文を初期値に入れる。
  併せてフォーム上に `会社情報を参照中` の補助文と、`会社情報を再反映` ボタンを追加する。再反映は manual action のみで、既存入力の暗黙上書きはしない。
  AI 仕事内容生成 route へ送る `businessContents` は、その prefill 後の値を使うだけで route 契約は変えない。
- **影響範囲**:
  [src/components/job-postings/JobPostingForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/job-postings/JobPostingForm.tsx)
  create mode 初期値と再反映 UI。
  [src/lib/job-postings/company-business-summary.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/job-postings/company-business-summary.ts)
  company 情報からの導出 helper 新設。
  [src/app/job-postings/new/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/job-postings/new/page.tsx)
  form へ company 情報を渡す必要があれば調整。
  [src/components/job-postings/JobPostingForm.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/job-postings/JobPostingForm.test.tsx)
  初期値/再反映の回帰テスト。
- **実装ステップ**:
  1. company business summary helper を作り、対応業種ラベル + 得意分野 + 強みを 200〜300 文字程度へ整形する pure function を追加する。
  2. create mode の `JobPostingForm` 初期 state で `businessContents` が空の時だけ helper 結果を差し込む。
  3. `会社情報を再反映` ボタンを `businessContents` セクション近辺へ置き、押した時だけ current company 由来 summary を再投入する。
  4. helper と form test を追加し、create only / edit no-overwrite / manual overwrite の 3 ケースを固定する。
- **リスクとロールバック**:
  自動反映が強すぎると求人固有情報を潰す。だから初期 1 回 + 明示ボタンだけに絞る。
  ロールバックは helper と form UI の撤去で済み、DB 影響はない。
- **テスト計画**:
  create mode で `businessContents` 初期値に company summary が入ること。
  edit mode では既存 `businessContents` が維持されること。
  manual `会社情報を再反映` クリックで値が更新されること。
- **未決事項**:
  なし。company 情報の導出元と一方向 prefill 方針を固定済み。
