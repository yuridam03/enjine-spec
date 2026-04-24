### 求人画像項目ラベルに必須マークを表示する
- **背景/目的**:
  求人画像は審査提出時に 1 枚以上必須だが、フォーム上のラベルに赤い必須マークがなく、取引先が「必須だと分かりにくい」と指摘している。既存の validation を変えず、UI 上でも必須を明示する。
- **非ゴール**:
  画像必須ルールそのものの変更、helper copy の再設計、画像 uploader UX の刷新はやらない。
- **関連する過去plan**:
  [2026-04-04_job-posting-image-required.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_job-posting-image-required.md)
  審査提出時に画像を必須化した task。
- **前提条件・制約**:
  必須なのは「審査提出時」であり、下書き保存では引き続き任意。今回の表示はこの nuance を崩さない。
  既存の helper copy `求人画像を追加するには...` は残し、ラベルだけに視覚マーカーを足す。
- **設計方針**:
  `求人画像` ラベルに既存フォームの required marker スタイルを合わせて赤い `*` もしくは `必須` バッジを追加する。
  helper copy と submit validation はノータッチ。UI-only task として閉じる。
- **影響範囲**:
  [src/components/job-postings/JobPostingForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/job-postings/JobPostingForm.tsx)
  [src/__tests__/unit/components/job-postings/JobPostingForm.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/unit/components/job-postings/JobPostingForm.test.tsx)
- **実装ステップ**:
  1. 既存フォーム内で required indicator に使っているスタイルを確認し、求人画像ラベルへ流用する。
  2. `JobPostingForm` の画像 uploader 見出しに赤い必須マークを追加する。
  3. helper copy と validation が unchanged であることを test で固定する。
- **リスクとロールバック**:
  見た目だけの変更なのでリスクは低いが、「下書きでも必須」と誤読されると困る。helper copy はそのまま残してニュアンスを担保する。
  ロールバックはラベル変更を戻すだけ。
- **テスト計画**:
  画像ラベルに required indicator が出ること。
  既存 helper copy が残ること。
  下書き保存/審査提出の validation 挙動が変わらないこと。
- **未決事項**:
  なし。既存 required marker に揃えるだけで着手してよい。
