# タスク54-2: 請求書CRUD API

> 親Plan: `docs/plans/2026-03-17_task54-invoice-billing.md`
> 依存: タスク54-1（DBスキーマ & 型定義）が完了していること

## 背景/目的

請求書の作成・取得・更新・削除・一覧検索のAPIエンドポイントを実装する。
消費税計算ロジック（税率ごとの端数切り捨て）と請求書番号の自動採番も含む。

## 非ゴール

- ステータス遷移API（発行・取消 — 54-3）
- PDF生成（54-3）
- 入金管理API（54-3）
- UI実装（54-4）

## 前提条件・制約

- 54-1のDBスキーマが適用済み
- 認証: JWT + SMS認証済み + 本登録企業（active）のみ
- 既存API規約に準拠（`/api/invoices/[id]/...`、NextResponse パターン）
- 請求書の作成・編集は企業の admin/member 両方が可能
- 下書き（draft）状態のみ編集・削除可能

## 設計方針

### APIエンドポイント

| メソッド | パス | 概要 |
|----------|------|------|
| POST | `/api/invoices` | 請求書作成（明細込み） |
| GET | `/api/invoices` | 一覧取得（検索・フィルタ・ページネーション） |
| GET | `/api/invoices/[id]` | 詳細取得（明細・入金記録含む） |
| PATCH | `/api/invoices/[id]` | 更新（draft のみ） |
| DELETE | `/api/invoices/[id]` | 削除（draft のみ） |

### 消費税計算ユーティリティ

```typescript
// src/lib/invoice/tax.ts
function calculateItemAmount(quantity: number, unitPrice: number): number {
  // 行金額 = floor(quantity × unit_price)
  // quantity は小数2桁まで許容、unit_price は整数（円）
  return Math.floor(quantity * unitPrice)
}

function calculateInvoiceTotals(items: InvoiceItemInput[]): {
  subtotalAmount: number;   // 税抜合計（全行のamount合計）
  taxAmount8: number;       // 8%消費税額（切り捨て）
  taxAmount10: number;      // 10%消費税額（切り捨て）
  totalAmount: number;      // 税込合計
}

// 計算ロジック:
// 1. 各明細の amount = floor(quantity × unit_price)
// 2. 税率8%の明細の amount 合計を算出
// 3. 税率10%の明細の amount 合計を算出
// 4. subtotalAmount = 全明細の amount 合計
// 5. taxAmount8 = Math.floor(税率8%合計 × 0.08)
// 6. taxAmount10 = Math.floor(税率10%合計 × 0.10)
// 7. totalAmount = subtotalAmount + taxAmount8 + taxAmount10
```

### 請求書番号の採番

```typescript
// src/lib/invoice/numbering.ts
// フォーマット: INV-XXXXX（企業ごとの通し番号5桁）
// 例: INV-00001, INV-00002, ...
//
// 採番手順:
// 1. SELECT last_invoice_seq FROM companies WHERE id = companyId FOR UPDATE
// 2. new_seq = last_invoice_seq + 1
// 3. UPDATE companies SET last_invoice_seq = new_seq WHERE id = companyId
// 4. invoice_number = 'INV-' + new_seq.toString().padStart(5, '0')
// 5. UNIQUE(company_id, invoice_number) 制約で安全性を保証
async function generateInvoiceNumber(
  supabase: SupabaseClient, companyId: string
): Promise<string>
```

### 一覧検索パラメータ

```
GET /api/invoices?
  status=draft|issued|payment_confirmed|cancelled
  &client_name=検索文字列
  &issue_date_from=2026-01-01
  &issue_date_to=2026-03-31
  &page=1
  &per_page=20
  &sort=issue_date_desc|created_at_desc|total_amount_desc
```

## 影響範囲

- `src/app/api/invoices/route.ts` — POST（作成）+ GET（一覧）
- `src/app/api/invoices/[id]/route.ts` — GET（詳細）+ PATCH（更新）+ DELETE（削除）
- `src/lib/invoice/tax.ts` — 消費税計算
- `src/lib/invoice/numbering.ts` — 請求書番号採番

## 実装ステップ

1. **消費税計算ユーティリティ**
   - `src/lib/invoice/tax.ts` 作成
   - 税率ごとの合計・切り捨て計算
   - ユニットテスト作成
   - → コミットポイント

2. **請求書番号採番ロジック**
   - `src/lib/invoice/numbering.ts` 作成
   - トランザクション内での連番生成
   - ユニットテスト作成
   - → コミットポイント

3. **POST /api/invoices（作成）**
   - リクエストバリデーション
   - 明細の一括作成（トランザクション）
   - 消費税自動計算
   - 請求書番号自動採番
   - → コミットポイント

4. **GET /api/invoices（一覧）+ GET /api/invoices/[id]（詳細）**
   - 検索フィルタ・ページネーション
   - 詳細は明細 + 入金記録を JOIN で取得
   - → コミットポイント

5. **PATCH /api/invoices/[id]（更新）+ DELETE /api/invoices/[id]（削除）**
   - draft ステータスチェック
   - 明細の差し替え（全削除→再作成）
   - 消費税再計算
   - → コミットポイント

## テスト計画

### ユニットテスト
- 消費税計算: 10%のみ、8%のみ、混在、0円、大金額
- 端数処理: 切り捨ての正確性（例: 999円 × 10% = 99円, not 100円）
- 請求書番号: フォーマット検証、連番の一意性

### 結合テスト
- 請求書CRUD一連のフロー
- 他社の請求書へのアクセス拒否
- draft以外の更新・削除拒否
- バリデーションエラー（不正な税率、空の明細等）

## リスク

- 請求書番号の競合: `SELECT ... FOR UPDATE` でロックし、同時作成でも安全。UNIQUE(company_id, invoice_number) で二重保証
- 明細の差し替え方式: 全削除→再作成は単純だがパフォーマンスに注意（明細数が多い場合）
- 行金額の端数: `floor(quantity × unit_price)` で常に整数化。quantity=1.5, unit_price=333 → amount=499（切り捨て）
