### 管理画面で会社統合を可能にする（Admin UI / API）
- **背景/目的**:
  DB 側の merge RPC があっても、admin が安全に target を選び、確認して実行できる UI がなければ運用で事故る。source company detail から בלבד admin が統合を実行できる画面と route を追加する。
- **非ゴール**:
  DB 再配線ロジックの実装、一般企業向け UI 露出、bulk merge はやらない。
- **関連する過去plan**:
  [2026-04-08_admin-company-merge.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-company-merge.md)
  [2026-04-08_admin-company-merge-db-rpc.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_admin-company-merge-db-rpc.md)
- **前提条件・制約**:
  DB child が先に入っていること。
  merge UI は admin detail のみ。list 画面に bulk action は置かない。
  target 選択は active company のみ、source 自身は除外する。
- **設計方針**:
  `GET /api/admin/companies/search?query=` を追加し、merge dialog 用に `id/name/address/status` を返す。active 企業のみ対象。
  `POST /api/admin/companies/[id]/merge` は body に `targetCompanyId`, `reason`, `confirmationText` を受け、`"MERGE"` 一致を必須にする。
  `src/app/admin/companies/[id]/page.tsx` に merge セクションを追加し、source company が未統合の時だけ表示する。完了後は canonical target へのリンクと merge audit 概要を出す。
- **影響範囲**:
  [src/app/admin/companies/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/companies/[id]/page.tsx)
  merge UI 本体。
  [src/app/api/admin/companies/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/companies/route.ts)
  search endpoint 拡張または merge 用 query 追加。
  [src/app/api/admin/companies/[id]/merge/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/companies/[id]/merge/route.ts)
  実行 route 新設。
  [src/__tests__/integration/admin/companies](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/integration/admin/companies)
  route test。
- **実装ステップ**:
  1. admin company search endpoint を追加し、active company を name 前方/部分一致で返す。source id は除外する。
  2. `POST /api/admin/companies/[id]/merge` を追加し、admin 認可・body validation・`confirmationText === 'MERGE'`・RPC 呼び出し・409/400/500 マッピングを実装する。
  3. admin company detail に merge UI を追加し、target 検索、理由入力、確認テキスト入力、実行後 redirect/refresh を実装する。
  4. source company が既に `merged_into_company_id` を持つ場合は form を隠し、target へのリンクだけ表示する。
  5. route test で non-admin reject、same-company reject、success 時 RPC 呼び出し、UI test で confirmation gating を固定する。
  6. manual spot check として admin detail から target 検索 -> merge 実行 -> target へ遷移できることを確認する。
- **リスクとロールバック**:
  誤統合が最大リスクなので、確認テキストと理由必須は外さない。target 検索結果にも会社名 + 住所を必ず出す。
  ロールバックは UI/route を戻すだけでよく、DB undo は DB child の運用手順に従う。
- **テスト計画**:
  merge route: admin だけ成功すること、invalid body / source=target / already merged を reject すること。
  UI: target 未選択・理由未入力・confirmation 不一致では送信できないこと。
- **未決事項**:
  なし。実行導線は admin detail 1 箇所、確認文 `"MERGE"` 必須で固定する。
