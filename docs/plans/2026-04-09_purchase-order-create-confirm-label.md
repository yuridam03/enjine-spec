### 発注書作成画面の「下書き保存」ボタンを「確認」に変更
- **背景/目的**:
  取引先から、発注書作成画面の CTA `下書き保存` はユーザーの心理として「そこで終わる」ように見え、実際の確認導線とズレると指摘された。create 画面では `確認` へ改め、詳細画面遷移前提の文言に寄せる。
- **非ゴール**:
  発注書作成 API の保存タイミング変更、下書き保存ロジックの廃止、詳細画面のボタン文言変更は行わない。
- **関連する過去plan**:
  [2026-04-08_purchase-order-payment-info-pdf.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_purchase-order-payment-info-pdf.md)
  発注書 create 画面の直近 plan。
- **前提条件・制約**:
  create 画面の submit は引き続き `/api/purchase-orders` を叩いて発注書を生成し、そのまま `/purchase-orders/[id]` へ push する。
  変更は create page の heading 説明文と submitLabel に限定し、`PurchaseOrderForm` の共通 submit label prop を壊さない。
- **設計方針**:
  page 説明文 `承認済みマッチングから発注書を下書き保存する。` を `承認済みマッチングから発注書内容を入力し、確認へ進む。` に変更する。
  `PurchaseOrderForm` へ渡す `submitLabel` は `確認` に変更する。
  成功時の挙動は現状維持で、詳細画面へ遷移させる。
- **影響範囲**:
  [src/app/(protected)/purchase-orders/new/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/new/page.tsx)
  [src/app/(protected)/purchase-orders/new/page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/new/page.test.tsx)
- **実装ステップ**:
  1. `purchase-orders/new/page.tsx` の説明文を `確認へ進む` 前提の文言へ変更する。
  2. `PurchaseOrderForm` に渡す `submitLabel="下書き保存"` を `submitLabel="確認"` に変更する。
  3. page test の click target を `確認` に更新し、submit 後の redirect は従来どおり `/purchase-orders/:id` のままであることを固定する。
- **リスクとロールバック**:
  実際には create API で保存が走るため、完全な確認-only ではない。そこで説明文にも `入力し、確認へ進む` と入れて誤解を減らす。
  ロールバックは文言差し戻しのみ。
- **テスト計画**:
  `src/app/(protected)/purchase-orders/new/page.test.tsx`
  - `確認` ボタン押下で create API が呼ばれ、詳細画面に遷移すること
  - create page の説明文が新文言になっていること
- **未決事項**:
  なし。copy-only task としてそのまま実装に入れる。
