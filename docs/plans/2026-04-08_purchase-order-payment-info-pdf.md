### 発注書に支払情報項目を追加しPDFにも表示
- **背景/目的**:
  `src/components/purchase-orders/PurchaseOrderForm.tsx` と `src/lib/pdf/purchase-order-template.tsx` には `支払条件` はあるが、取引先がそのまま送金先や振込条件を書ける `支払情報` の専用欄がない。今回のタスクでは、発注書ヘッダー情報として `支払情報` を order 単位で保持し、作成/編集/詳細/PDF の全経路で同じ値を扱えるようにする。
- **非ゴール**:
  支払ステータス管理、請求書連携、複数口座の構造化入力、発注書明細ごとの支払条件分離、PDF レイアウト全面改修はやらない。
- **関連する過去plan**:
  [2026-03-17_task53-2_crud-api.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task53-2_crud-api.md)
  発注書 CRUD API の元設計。今回の追加フィールドはその延長で扱う。
  [2026-03-17_task53-5_ui.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task53-5_ui.md)
  発注書フォーム/詳細 UI の元契約。
  [2026-04-06_purchase-order-pdf-japanese-linebreak-fix.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-06_purchase-order-pdf-japanese-linebreak-fix.md)
  発注書 PDF の責務境界。今回も `react-pdf` テンプレート内で完結させる。
- **前提条件・制約**:
  `purchase_orders` には `payment_terms` が既に存在するため、今回の `支払情報` は別フィールド `payment_information` として追加し、`payment_terms` を上書きしない。
  支払情報は複数行自由記述を許可する。初回は `text nullable` とし、最大 1000 文字、空文字は `null` に正規化する。
  表示は order 単位でよく、`purchase_order_items` や `projects` へ派生保存しない。
  PDF は既存の `【発注者】` / `工期・支払条件・納品条件` ブロックの下に 1 行追加し、レイアウト段組みは変えない。
- **設計方針**:
  DB は migration で `purchase_orders.payment_information text null` を追加し、API helper の camelCase は `paymentInformation` に統一する。
  `PurchaseOrderForm` では `支払情報` textarea を `支払条件` の直後に追加し、create/edit 両方で送る。`paymentTerms` と同列の order metadata として扱い、必須にはしない。
  `validatePurchaseOrderInput()` は `paymentInformation` を optional string として受け、`trimOptionalString(..., 1000)` の validation を追加する。
  `PurchaseOrderDetailPage` と PDF テンプレートは `paymentInformation ?? '未設定'` を表示する。PDF 文言は `支払情報` で固定し、`支払条件` とは別行にする。
- **影響範囲**:
  [supabase/migrations](/Users/uenoyama/claude_projects/enjine_app/supabase/migrations)
  `purchase_orders.payment_information` 追加 migration。
  [src/lib/purchase-orders/helpers.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/purchase-orders/helpers.ts)
  request validation / response mapping。
  [src/components/purchase-orders/PurchaseOrderForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/purchase-orders/PurchaseOrderForm.tsx)
  create/edit 入力欄追加。
  [src/app/(protected)/purchase-orders/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/[id]/page.tsx)
  詳細画面表示。
  [src/lib/pdf/purchase-order-template.tsx](/Users/uenoyama/claude_projects/enjine_app/src/lib/pdf/purchase-order-template.tsx)
  PDF 表示。
  [src/app/api/purchase-orders/__tests__/route.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/__tests__/route.test.ts)
  [src/app/(protected)/purchase-orders/new/page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/new/page.test.tsx)
  [src/app/api/purchase-orders/[id]/pdf/__tests__/route.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/[id]/pdf/__tests__/route.test.ts)
  主要回帰テスト。
- **実装ステップ**:
  1. migration を追加し、`purchase_orders.payment_information text` を追加する。既存 row は `null` のままとし backfill は不要。
  2. `src/lib/purchase-orders/helpers.ts` に `paymentInformation` の request/response mapping を追加し、create/update validation で `1000` 文字上限を固定する。
  3. `src/components/purchase-orders/PurchaseOrderForm.tsx` に `paymentInformation` state と textarea を追加し、submit payload へ含める。edit 初期値も `initialData.paymentInformation` から復元する。
  4. `src/app/(protected)/purchase-orders/[id]/page.tsx` に `支払情報` 表示を追加し、未設定時は `未設定` を出す。
  5. `src/lib/pdf/purchase-order-template.tsx` に `支払情報` 行を追加し、既存の `支払条件` / `納品条件` と同じテキスト流し込みで出力する。
  6. API/UI/PDF テストを更新し、create・update・detail・pdf の各経路で `paymentInformation` が round-trip することを固定する。
- **リスクとロールバック**:
  リスクは `payment_terms` と意味が重なって UI が分かりにくくなることだが、今回の仕様では `支払条件=支払タイミング/条件`、`支払情報=振込先や備考` に分けてラベルで吸収する。
  ロールバックは migration を revert し、helper/form/detail/pdf の `paymentInformation` 参照を戻すだけでよい。既存の発注書ステータスや PDF 生成 API には影響しない。
- **テスト計画**:
  `POST /api/purchase-orders` と `PUT /api/purchase-orders/[id]` で `paymentInformation` が保存されること。
  `GET /api/purchase-orders/[id]` のレスポンスに `paymentInformation` が含まれること。
  create/edit UI で入力した `支払情報` が詳細画面へ反映されること。
  PDF route のレスポンス生成時に `支払情報` 行が含まれること。
- **未決事項**:
  なし。保存先は `purchase_orders.payment_information`、UI は任意入力、PDF は `支払情報` 行追加で固定して着手してよい。
