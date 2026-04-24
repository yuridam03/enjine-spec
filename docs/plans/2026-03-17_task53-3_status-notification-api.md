# タスク53-3: ステータス管理API + 通知（受発注管理）

> 親Plan: `docs/plans/2026-03-17_task53-order-management.md`
> 依存: 53-1（DBスキーマ）, 53-2（CRUD API）

## 背景/目的

発注書のステータス遷移（送信・承認・差戻・復帰・完了・取消）APIと、遷移時の通知送信を実装する。

## 非ゴール

- PDF生成（送信時のPDF自動生成は53-4で対応）
- UI → 53-5

## 前提条件・依存

- 53-1, 53-2 が完了していること
- 既存通知システム（`notifications` テーブル + LINE通知）が利用可能
- 管理者の定義: `users.role = 'admin'`（既存の企業内権限モデル）

## ステータス遷移ルール

| 現在のステータス | 許可される遷移 | 操作者 |
|-----------------|---------------|--------|
| draft | → sent | 発注元企業のユーザー（明細1件以上必須） |
| sent | → approved | 受注先企業の管理者（`users.role='admin'`） |
| sent | → rejected | 受注先企業の管理者 |
| rejected | → draft | 発注元企業のユーザー（修正して再送信のため） |
| approved | → completed | 発注元企業の管理者 |
| draft, sent, approved | → cancelled | 発注元企業の管理者 |

**冪等性方針**: 既に目的のステータスの場合は200を返す（再実行は成功扱い）。
**競合遷移対策**: ステータス更新は `WHERE status = :expected_from` 条件付き。0行更新なら409 Conflict。

## 実装ステップ

### Step 1: ステータス遷移バリデーション

**ファイル:** `src/lib/purchase-orders/status-machine.ts`

```typescript
export function canTransition(from: PurchaseOrderStatus, to: PurchaseOrderStatus): boolean
export function getRequiredRole(transition: { from: PurchaseOrderStatus; to: PurchaseOrderStatus }): {
  side: 'ordering' | 'receiving'
  role?: 'admin'  // undefinedなら一般ユーザーでもOK
}
```

**テスト:** `src/lib/purchase-orders/__tests__/status-machine.test.ts`
- 全許可遷移パターンの確認（draft→sent, sent→approved, sent→rejected, rejected→draft, approved→completed, *→cancelled）
- 不正遷移の拒否（completed→draft, cancelled→sent, rejected→approved 等）
- 操作者要件の確認（各遷移でordering/receivingのどちらか、admin必須かどうか）

### Step 2: 送信・承認・差戻API

**ファイル:** `src/app/api/purchase-orders/[id]/send/route.ts`
- POST: draft → sent
- **明細1件以上チェック**（0件なら400 Bad Request）
- sent_at を現在時刻に設定
- `createAdminClient()` でRLSバイパスしてステータス更新
- `WHERE status = 'draft'` 条件付き（競合対策）
- 受注先企業の全ユーザーに通知（`purchase_order_sent`）

**ファイル:** `src/app/api/purchase-orders/[id]/approve/route.ts`
- POST: sent → approved
- 操作者: 受注先企業の管理者のみ（`users.role='admin'` + `receiving_company_id`チェック）
- approved_at, approved_by_user_id を設定
- 発注元企業の全ユーザーに通知（`purchase_order_approved`）

**ファイル:** `src/app/api/purchase-orders/[id]/reject/route.ts`
- POST: sent → rejected
- 操作者: 受注先企業の管理者のみ
- rejection_reason を保存（リクエストbodyで必須）
- 発注元企業の全ユーザーに通知（`purchase_order_rejected`）

### Step 3: 差し戻し復帰・完了・取消API

**ファイル:** `src/app/api/purchase-orders/[id]/revert/route.ts`
- POST: rejected → draft
- 操作者: 発注元企業のユーザー
- rejection_reason はクリアしない（履歴として保持。修正後に再送信すればsentで上書き）

**ファイル:** `src/app/api/purchase-orders/[id]/complete/route.ts`
- POST: approved → completed
- 操作者: 発注元企業の管理者のみ

**ファイル:** `src/app/api/purchase-orders/[id]/cancel/route.ts`
- POST: draft/sent/approved → cancelled
- 操作者: 発注元企業の管理者のみ
- sent/approved からの取消時は相手企業に通知（`purchase_order_cancelled`）

### Step 4: 通知ヘルパー

**ファイル:** `src/lib/purchase-orders/notifications.ts`

- `notifyPurchaseOrderStatusChange()` — ステータス変更時の通知送信
  - 対象ユーザー（発注元 or 受注先の全ユーザー）を `users` テーブルから取得
  - notifications テーブルにINSERT
  - LINE通知送信（既存の `sendLineNotification()` を利用）

- **通知テンプレート:**
  - sent: 「{company}から発注書が届きました: {title}」
  - approved: 「発注書が承認されました: {title}」
  - rejected: 「発注書が差し戻されました: {title}（理由: {reason}）」
  - cancelled: 「発注書が取り消されました: {title}」

- **通知失敗時の方針:**
  - DB更新（ステータス遷移）は成功扱いとする
  - LINE通知失敗はログ出力のみ（console.error）で処理を継続
  - アプリ内通知（notifications INSERT）失敗もログ出力のみ
  - 再送キューは将来対応（現時点ではベストエフォート）

**コミットポイント:** Step 4完了後にコミット。

## テスト計画

- ステータス遷移の単体テスト（全パターン + 不正遷移拒否）
- 各APIの結合テスト（認証・権限チェック含む）
- 冪等性テスト（同じ遷移の二重実行が200を返すこと）
- 競合遷移テスト（sent→approvedとsent→cancelledの同時実行で片方が409）
- 通知の生成確認（notifications テーブルにINSERTされること）
- 不正遷移のブロック確認（403/409）
