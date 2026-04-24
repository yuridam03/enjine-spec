## タスク53-5 再レビュー

### 対象
- `src/app/(protected)/purchase-orders/`
- `src/app/api/purchase-orders/`
- 関連コンポーネント・ライブラリ・テスト
- Plan: `docs/plans/2026-03-17_task53-5_ui.md`

### 結論
- 差し戻し操作のUI/API契約不整合、更新APIの非トランザクション化、Plan未達が残っているため、このままでは通せない。

### Findings

1. **High**: 差し戻しボタンが常に 400 になる。
   - UI は `runAction('reject', { reason })` を送っているが、API は `rejectionReason` しか読まないため、受注先管理者が差し戻しできない。
   - 参照: `src/app/(protected)/purchase-orders/[id]/page.tsx:192-195`, `src/app/api/purchase-orders/[id]/reject/route.ts:35-43`

2. **High**: 下書き更新 API が Plan で要求されたトランザクションを満たしておらず、失敗時に発注書を壊す。
   - ヘッダ更新 → 明細全削除 → 明細再挿入を直列実行しており、最後の insert が失敗すると totals だけ更新済み・明細0件の壊れた draft が残る。
   - 参照: `src/app/api/purchase-orders/[id]/route.ts:161-189`, Plan `docs/plans/2026-03-17_task53-2_crud-api.md`

3. **Medium**: 詳細画面の成功後更新が成立していない。
   - データ取得は `useEffect` の client fetch だけなのに、各アクション成功後は `router.refresh()` しかしていない。これでは同一クライアントコンポーネント内の `purchaseOrder` state が再取得されず、バッジや操作ボタンが古いまま残る。
   - 参照: `src/app/(protected)/purchase-orders/[id]/page.tsx:64-87`

4. **Medium**: Plan Step 6 が未実装。
   - ナビゲーションに「受発注」が追加されておらず、応募管理側にも `approved` 応募から `/purchase-orders/new?applicationId=...` へ飛ぶ導線がない。
   - 参照: `src/app/company/layout.tsx:1-23`, `src/app/projects/[id]/applications/page.tsx:105-110`, `src/components/applications/ApplicationList.tsx:113-170`, Plan `docs/plans/2026-03-17_task53-5_ui.md`

5. **Medium**: 詳細画面の「相手企業プロフィール」リンクが受注側閲覧時に誤る。
   - 常に `receivingCompany` をリンクしているので、受注側ユーザーは自社プロフィールへ飛ばされる。Plan の「相手企業プロフィール」と整合しない。
   - 参照: `src/app/(protected)/purchase-orders/[id]/page.tsx:251-260`

6. **Medium**: テストが今回の不具合と Plan 未達を拾えていない。
   - 詳細ページテストは reject payload を検証しておらず、成功後の再取得も検証していない。一覧/応募管理まわりも「行全体クリック」「導線追加」を見ていない。
   - さらに関連統合テスト自体が型チェックを通っていない。
   - 参照: `src/app/(protected)/purchase-orders/[id]/page.test.tsx:114-143`, `src/app/(protected)/purchase-orders/page.test.tsx:51-116`, `src/__tests__/integration/purchase-orders.test.ts:341`

### 検証
- `npx vitest run 'src/app/(protected)/purchase-orders/page.test.tsx' 'src/app/(protected)/purchase-orders/new/page.test.tsx' 'src/app/(protected)/purchase-orders/[id]/page.test.tsx' 'src/app/(protected)/purchase-orders/[id]/edit/page.test.tsx' 'src/app/api/purchase-orders/__tests__/route.test.ts' 'src/app/api/purchase-orders/__tests__/status-routes.test.ts' 'src/app/api/purchase-orders/[id]/pdf/__tests__/route.test.ts' 'src/lib/purchase-orders/__tests__/tax-calculator.test.ts' 'src/lib/purchase-orders/__tests__/status-machine.test.ts' 'src/lib/purchase-orders/__tests__/notifications.test.ts' 'src/lib/purchase-orders/helpers.test.ts' 'src/lib/pdf/__tests__/font-setup.test.ts' 'src/lib/pdf/__tests__/purchase-order-template.test.ts' 'src/components/purchase-orders/PurchaseOrderItemsForm.test.tsx' 'src/components/purchase-orders/PurchaseOrderStatusBadge.test.tsx'` は通過
- `npx vitest run src/__tests__/integration/purchase-orders.test.ts` は通過
- `npm run type-check` は失敗（対象関連では `src/__tests__/integration/purchase-orders.test.ts:341` を確認）

### 補足
- `scripts/acp/run_codex_review.sh code-reviewer implementation`
- `scripts/acp/run_codex_review.sh security implementation`
- 上記は環境側の不備で失敗。1回目は `timeout` 不在、回避後は `codex-delegate` 呼び出しに必須 prompt が渡されていない。
