### 発注書PDFの日本語テキストが縦書き(1文字ずつ改行)になっている問題の修正
- **背景/目的**:
  `src/lib/pdf/purchase-order-template.tsx` は `@react-pdf/renderer` + `Noto Sans JP` で発注書 PDF を生成しているが、日本語テキストが 1 文字ずつ改行されて縦書きのように積まれる不具合が報告されている。原因は react-pdf の既知問題で、日本語をデフォルトの hyphenation engine が不適切に分割するためであり、`Font.registerHyphenationCallback((word) => [word])` を `font-setup` に一度だけ登録して、日本語を単語単位のまま流す構成へ寄せる。関連: `https://github.com/diegomura/react-pdf/issues/861`
- **非ゴール**:
  発注書のレイアウト変更、PDF 文言やスタイルの修正、フォントファイル差し替え、OCR や視覚比較ベースの PDF 回帰テスト追加、英語長文や URL の折り返し最適化までは今回やらない。
- **関連する過去plan**:
  [2026-03-17_task53-order-management.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task53-order-management.md)
  発注書機能全体の親 Plan。purchase-order PDF が react-pdf ベースで生成される前提と、発注書出力の責務境界を定義している。
  [2026-03-17_task54-3_invoice-status-pdf.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task54-3_invoice-status-pdf.md)
  shared な `src/lib/pdf/font-setup.ts` と `Noto Sans JP` 採用の背景。今回の hyphenation 対応が請求書 PDF 側にも波及する理由づけになる。
- **前提条件・制約**:
  `src/lib/pdf/font-setup.ts` は発注書だけでなく `src/lib/invoice/pdf.tsx` からも共有されているため、hyphenation callback は shared PDF path 全体へ作用する。
  現状の `ensurePdfFontsRegistered()` は module scope の `registered` / `fontEnabled` で再実行を抑止している。今回の callback 登録も別 guard を持たせ、同一 process 内で `Font.registerHyphenationCallback` を二重登録しない必要がある。
  callback 登録位置は要件どおり `Font.register(...)` の直後に限定し、フォントファイル欠落時の fallback と console error の既存挙動は「初回 missing-font 判定後は同一 process 内で再ログしない」形で維持する。
  既存の `purchase-order-template.test.ts` は PDF buffer の生成可否しか見ておらず、改行アルゴリズムまでは検出できない。今回の回帰防止は `font-setup.test.ts` で callback 登録を直接固定する。
  `Font.registerHyphenationCallback((word) => [word])` はデフォルトの単語分割を全体的に止めるため、長い英数字 token の折り返し性は悪化しうる。今回の要求は日本語崩れの停止を優先する。
- **設計方針**:
  `src/lib/pdf/font-setup.ts` に hyphenation 登録専用の module flag を追加し、`Font.register(...)` 成功直後に `Font.registerHyphenationCallback((word: string) => [word])` を一度だけ呼ぶ。`registered` は「font と hyphenation の両方が使える ready state」を表すものとして、両登録成功後にだけ `true` にする。
  missing-font の既存挙動維持は `registered` とは別の `missingFontChecked` ないし `attemptedWithoutFonts` guard で担保する。フォントファイルが無い時はこの guard を立てて `fontEnabled=false` のまま返し、同一 process 内の再呼び出しでは再ログ・再登録をしない。
  `Font.register(...)` または `Font.registerHyphenationCallback(...)` が途中で throw した場合は `registered=false` / `fontEnabled=false` / `hyphenationRegistered=false` の retry 可能状態へ戻し、次回 `getPdfFontFamily()` では `Font.register(...)` からやり直す。callback failure 後に `Font.register(...)` が再実行される挙動は simplicity 優先で許容する。
  `getPdfFontFamily()` の公開 API は変えず、purchase-order / invoice の両 PDF が既存 import のまま修正恩恵を受ける構成を維持する。`src/lib/pdf/purchase-order-template.tsx` は主に consumer としての回帰確認対象であり、JSX や style の変更は原則入れない。
  `src/lib/pdf/__tests__/font-setup.test.ts` では `Font.register` に加えて `Font.registerHyphenationCallback` を mock 化し、成功時に callback が 1 回だけ登録されること、`Font.register(...)` の直後に callback が呼ばれること、callback 本体が入力文字列を分割せず `[word]` を返すこと、再呼び出しでも登録回数が増えないことを確認する。
  フォントファイル欠落ケースでは従来どおり `getPdfFontFamily()` が `undefined` を返し、`Font.register` と `Font.registerHyphenationCallback` の両方が呼ばれず、同一 module instance 上で 2 回呼んでも missing-font log が 1 回だけで増えないことを維持する。
- **影響範囲**:
  [src/lib/pdf/font-setup.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/pdf/font-setup.ts)
  shared PDF font 登録と hyphenation callback の追加本体。
  [src/lib/pdf/purchase-order-template.tsx](/Users/uenoyama/claude_projects/enjine_app/src/lib/pdf/purchase-order-template.tsx)
  発注書 PDF の直接 consumer。`getPdfFontFamily()` 経由で修正が効く経路を回帰対象として扱う。
  [src/lib/pdf/__tests__/font-setup.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/pdf/__tests__/font-setup.test.ts)
  callback 登録の unit regression を追加する主対象。
  [src/lib/pdf/__tests__/purchase-order-template.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/pdf/__tests__/purchase-order-template.test.ts)
  既存の PDF buffer 生成テストを focused verify 対象として再実行する。
  [src/lib/invoice/pdf.tsx](/Users/uenoyama/claude_projects/enjine_app/src/lib/invoice/pdf.tsx)
  実編集予定はないが、shared `font-setup` の変更が間接適用される consumer として影響を受ける。
- **実装ステップ**:
  1. `src/lib/pdf/__tests__/font-setup.test.ts` の mock を拡張し、`registerHyphenationCallback` 用 spy、callback capture、呼び出し順の記録を追加する。成功系で「フォント登録後に hyphenation callback が 1 回だけ登録され、`Font.register(...)` の直後に呼ばれ、`callback('日本語テキスト')` が `['日本語テキスト']` を返す」期待値を先に固定する。
  2. 同テストに再入防止と失敗復帰ケースを追加し、retryability case は **同一 import 済み module instance 上で 2 回連続呼び出して検証し、途中で `vi.resetModules()` や再 import を挟まない** ことを明記する。その上で `getPdfFontFamily()` を複数回呼んでも `Font.register` / `Font.registerHyphenationCallback` の回数が増えないこと、`registerHyphenationCallback` が初回 throw・2 回目 success の時に retry できること、`Font.register` が初回 throw・2 回目 success の時は callback が 0 回のまま retry できること、両失敗ケースで `console.error('PDF font registration failed:', error)` が維持されること、欠落フォント時に callback が未登録で missing-font log が 1 回だけであることを固定する。
  3. `src/lib/pdf/font-setup.ts` に hyphenation guard と missing-font guard を追加し、`Font.register(...)` の直後に `Font.registerHyphenationCallback((word: string) => [word])` を一度だけ呼ぶ。`registered` は両登録が成功した ready state として扱い、`Font.register(...)` または callback が失敗した時は `registered=false` / `fontEnabled=false` / `hyphenationRegistered=false` に戻して、次回は `Font.register(...)` から再試行する。missing-font 時だけは separate guard で再ログを抑止し、`Font.register` が throw した場合は `Font.registerHyphenationCallback` を呼ばないことも受け入れ条件に含める。
  4. `src/lib/pdf/purchase-order-template.tsx` と `src/lib/invoice/pdf.tsx` はどちらも編集対象外とし、`getPdfFontFamily()` 呼び出し経路が維持されていることだけ確認する。発注書テンプレートと請求書テンプレートの JSX / style は変更しない。
  5. 主検証は `npm test -- src/lib/pdf/__tests__/font-setup.test.ts src/lib/pdf/__tests__/purchase-order-template.test.ts` を通常 shell で focused 実行し、hyphenation 登録の unit 回帰と発注書 PDF buffer 生成の既存経路が両立することを確認する。あわせて請求書 PDF については render smoke test を今回追加しない代わりに、ローカルまたは test 環境で既存の請求書 PDF を 1 ケース手動 spot check するか、実施不能なら follow-up task を起票してから完了扱いにする。
  6. もし主検証コマンドが通常 shell でも `SecItemCopyMatching failed -50` に阻まれる場合は、代替ゲートとして `npm test -- src/lib/pdf/__tests__/font-setup.test.ts` の単体通過を必須にし、`purchase-order-template.tsx` / `invoice/pdf.tsx` が未編集で `getPdfFontFamily()` 呼び出し経路を維持していることを diff で確認する。これすら通せない場合は環境 blocker として止め、完了扱いにしない。
- **リスクとロールバック**:
  最大のリスクは、shared callback により請求書 PDF を含む全 react-pdf 出力で英数字長文の自動分割が止まり、狭いセル内で overflow しやすくなること。今回は日本語が 1 文字ごとに砕ける不具合解消を優先し、必要なら将来は script 判定付き callback へ拡張する。
  guard を早く立てすぎると、`Font.register` または callback 登録失敗後に再試行不能な半端状態を作る。Plan 実行時は callback 成功後にだけ hyphenation guard を立てる。
  rollback は `font-setup.ts` の hyphenation 登録と追加テストを戻すだけで済み、DB・API・PDF レイアウト資産のデータ rollback は不要。
- **テスト計画**:
  unit success: bundled font files が存在する時、`getPdfFontFamily()` が `Noto Sans JP` を返し、`Font.register` と `Font.registerHyphenationCallback` が各 1 回だけ呼ばれること。
  invocation order: `Font.registerHyphenationCallback` が `Font.register(...)` の直後に呼ばれ、要件どおりの登録順になること。
  callback shape: 登録された callback が任意の日本語文字列をそのまま 1 要素配列で返し、1 文字ごとの分割をしないこと。
  idempotency: 同一 module import 上で `getPdfFontFamily()` を複数回呼んでも callback 再登録が発生しないこと。
  font failure retryability: `Font.register` が初回 throw しても次回呼び出しで再試行でき、成功後は `getPdfFontFamily()` が正常復帰すること。
  font failure negative path: `Font.register` が throw した時は `Font.registerHyphenationCallback` が 0 回であること。
  retryability: `registerHyphenationCallback` が初回 throw しても次回呼び出しで再試行でき、成功後は `getPdfFontFamily()` が正常復帰すること。
  failure logging: `Font.register` / `registerHyphenationCallback` の失敗時に `console.error('PDF font registration failed:', error)` が維持されること。
  missing font fallback: フォントファイル欠落時は `getPdfFontFamily()` が `undefined` を返し、`Font.register` / `Font.registerHyphenationCallback` が呼ばれず、既存 error log が維持されること。
  missing font idempotency: 同一 module instance 上で missing-font 状態の `getPdfFontFamily()` を 2 回呼んでも error log が 1 回以上増えず、再登録も走らないこと。
  render regression: `npm test -- src/lib/pdf/__tests__/font-setup.test.ts src/lib/pdf/__tests__/purchase-order-template.test.ts` を通常 shell で実行し、`src/lib/pdf/__tests__/purchase-order-template.test.ts` の既存ケースで日本語を含む発注書 PDF buffer が引き続き生成できること。
  invoice impact validation: dedicated render smoke を追加しない代わりに、既存の請求書 PDF を 1 ケース手動 spot check するか、実施不能なら follow-up task を起票してから完了扱いにすること。
  fallback verification: 主検証が通常 shell でも `SecItemCopyMatching failed -50` に阻まれる場合は、`npm test -- src/lib/pdf/__tests__/font-setup.test.ts` の単体通過と、`src/lib/pdf/purchase-order-template.tsx` / `src/lib/invoice/pdf.tsx` が未編集で `getPdfFontFamily()` 呼び出し経路を維持している diff 確認を最低限の代替ゲートとする。代替ゲートすら満たせなければ environment blocker として完了不可にする。
- **未決事項**:
  請求書 PDF には `font-setup` の shared 変更が波及するが、現状は dedicated な `src/lib/invoice/pdf.tsx` render test が薄い。発注書修正後に請求書側で表示崩れ報告が出るようなら、別タスクで invoice PDF の直接 render smoke test を追加する。
  長い英数字 ID や URL を PDF の狭いセルに入れた時の折り返しは今回の callback では改善しない。業務帳票で実害が出た場合は、日本語だけ no-split にして ASCII は別ルールにする callback へ再設計する。
