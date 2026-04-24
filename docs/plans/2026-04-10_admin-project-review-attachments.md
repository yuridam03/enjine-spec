### 管理画面の案件審査で添付ファイルを確認できるようにする
- **背景/目的**:
  案件添付任意機能は投稿側では使えるが、運営の案件審査画面では添付画像/PDF を確認できない。審査担当が案件詳細から添付物を開けるようにし、別画面や DB 直接確認に逃げなくて済むようにする。
- **非ゴール**:
  添付ファイルの編集・削除、審査画面からの差し替え、添付の承認ステータス追加、attachment schema の変更はやらない。
- **関連する過去plan**:
  [2026-04-04_project-attachment.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_project-attachment.md)
  案件添付の保存方式と attachment 形状。
- **前提条件・制約**:
  `projects.attachments` は既に JSONB で保存済み、`publicUrl` も持っている。今回の task は **admin read-only 表示** に限定する。
  admin projects detail API は `select('*')` しているが response helper が `attachments` を落としているため、helper/response 型の拡張で済ませる。
  表示は画像サムネイル + 文書リンクで十分。lightbox や inline PDF viewer はやらない。
- **設計方針**:
  admin project detail response 型に `attachments` を追加し、既存の project attachments normalizer を再利用して JSON shape を統一する。
  admin project detail page に `添付ファイル` セクションを追加し、`kind === image` はサムネイル、`kind === document` はファイル名リンクで別 tab open にする。
  添付が無い案件ではセクションを出さない。審査アクションや status まわりの UI は触らない。
- **影響範囲**:
  [src/lib/admin/projects/helpers.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/admin/projects/helpers.ts)
  admin detail response に attachments を通す。
  [src/app/api/admin/projects/[id]/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/projects/%5Bid%5D/route.ts)
  response helper 呼び出しの拡張。
  [src/app/admin/projects/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/projects/%5Bid%5D/page.tsx)
  添付セクション追加。
  [src/__tests__/integration/admin-projects/project-detail.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/integration/admin-projects/project-detail.test.ts)
  もしくは同等の admin project detail test。
- **実装ステップ**:
  1. admin project detail helper の row/response 型へ `attachments` を追加し、既存 normalizer で `ProjectAttachment[]` に変換する。
  2. admin project detail API が helper 経由で attachments を返すようにする。
  3. admin page に `添付ファイル` セクションを追加し、画像・文書で表示を分ける。
  4. 添付なし案件では section を出さないか、`添付なし` の空 state に統一する。
  5. 添付表示が既存審査アクションや published/draft/rejected の表示を壊さないことを regression する。
- **リスクとロールバック**:
  `attachments` shape を admin helper 側で誤解すると admin page 全体が落ちる危険があるため、normalizer を使い回して自由 JSON を直接描画しない。
  ロールバックは admin helper と page の添付セクションを戻すだけでよい。
- **テスト計画**:
  admin detail API に attachments が含まれること。
  画像 1 件 + PDF 1 件の案件で両方が表示されること。
  添付なし案件では空 state または非表示になること。
- **未決事項**:
  なし。画像はサムネイル、文書はリンク、read-only admin extension として固定する。
