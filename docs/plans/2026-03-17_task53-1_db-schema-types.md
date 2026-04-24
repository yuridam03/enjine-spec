# タスク53-1: DBスキーマ・型定義（受発注管理）

> 親Plan: `docs/plans/2026-03-17_task53-order-management.md`

## 背景/目的

受発注管理機能のデータ基盤を構築する。purchase_orders / purchase_order_items テーブルの作成、CHECK制約、RLSポリシー、インデックス、TypeScript型定義を整備する。

## 非ゴール

- APIルートの実装 → 53-2, 53-3
- PDF生成 → 53-4
- UI実装 → 53-5

## 前提条件・依存

- 既存テーブル（applications, projects, companies, users）が存在すること
- 既存マイグレーションの命名規約: `YYYYMMDDHHMMSS_<description>.sql`
- `update_updated_at()` 関数が既に存在すること（`20260312000000_create_updated_at_function.sql`）
- lessons.md: UPDATE ポリシーには WITH CHECK 必須、RLS再帰問題に注意

## 実装ステップ

### Step 1: purchase_orders テーブル + CHECK制約

**ファイル:** `supabase/migrations/20260317100000_create_purchase_orders.sql`

```sql
CREATE TABLE purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  application_id UUID NOT NULL REFERENCES applications(id),
  project_id UUID NOT NULL REFERENCES projects(id),
  ordering_company_id UUID NOT NULL REFERENCES companies(id),
  receiving_company_id UUID NOT NULL REFERENCES companies(id),
  created_by_user_id UUID NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT,
  work_location TEXT,
  work_period_start DATE,
  work_period_end DATE,
  payment_terms TEXT,
  delivery_conditions TEXT,
  special_conditions TEXT,
  subtotal_amount BIGINT NOT NULL DEFAULT 0,
  tax_amount BIGINT NOT NULL DEFAULT 0,
  total_amount BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  sent_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by_user_id UUID REFERENCES users(id),
  rejection_reason TEXT,
  pdf_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- CHECK制約
ALTER TABLE purchase_orders ADD CONSTRAINT chk_po_status
  CHECK (status IN ('draft','sent','approved','rejected','completed','cancelled'));
ALTER TABLE purchase_orders ADD CONSTRAINT chk_po_amounts_non_negative
  CHECK (subtotal_amount >= 0 AND tax_amount >= 0 AND total_amount >= 0);
ALTER TABLE purchase_orders ADD CONSTRAINT chk_po_work_period
  CHECK (work_period_start IS NULL OR work_period_end IS NULL OR work_period_start <= work_period_end);

-- updated_at トリガー（テーブル名付きで命名 — 既存規約に合わせる）
CREATE TRIGGER purchase_orders_set_updated_at
  BEFORE UPDATE ON purchase_orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

**検証:** `supabase db reset` で適用成功 + CHECK制約が効くこと（不正値INSERT失敗）

### Step 2: purchase_order_items テーブル + CHECK制約

**ファイル:** `supabase/migrations/20260317100001_create_purchase_order_items.sql`

```sql
CREATE TABLE purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT '式',
  unit_price BIGINT NOT NULL DEFAULT 0,
  tax_rate NUMERIC(4,2) NOT NULL DEFAULT 10.00,
  amount BIGINT NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- CHECK制約
ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_quantity_positive
  CHECK (quantity > 0);
ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_unit_price_non_negative
  CHECK (unit_price >= 0);
ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_amount_non_negative
  CHECK (amount >= 0);
ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_tax_rate
  CHECK (tax_rate IN (8.00, 10.00));

CREATE TRIGGER purchase_order_items_set_updated_at
  BEFORE UPDATE ON purchase_order_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

**検証:** マイグレーション適用成功 + 制約テスト（不正税率・負の数量でINSERT失敗）

### Step 3: インデックス + RLSポリシー

**ファイル:** `supabase/migrations/20260317100002_purchase_orders_indexes_rls.sql`

```sql
-- インデックス
CREATE INDEX idx_purchase_orders_application_id ON purchase_orders(application_id);
CREATE INDEX idx_purchase_orders_ordering_company_id ON purchase_orders(ordering_company_id);
CREATE INDEX idx_purchase_orders_receiving_company_id ON purchase_orders(receiving_company_id);
CREATE INDEX idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX idx_purchase_order_items_purchase_order_id ON purchase_order_items(purchase_order_id);

-- RLS有効化
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;

-- purchase_orders: SELECT（発注元 or 受注先の所属ユーザー）
CREATE POLICY purchase_orders_select ON purchase_orders
  FOR SELECT USING (
    ordering_company_id = public.requesting_user_company_id()
    OR receiving_company_id = public.requesting_user_company_id()
  );

-- purchase_orders: INSERT（発注元企業の所属ユーザー）
CREATE POLICY purchase_orders_insert ON purchase_orders
  FOR INSERT WITH CHECK (
    ordering_company_id = public.requesting_user_company_id()
  );

-- purchase_orders: UPDATE（発注元のみ、draft内容編集用）
-- ステータス遷移は createAdminClient() (service_role) でRLSバイパスして実行
CREATE POLICY purchase_orders_update ON purchase_orders
  FOR UPDATE
  USING (ordering_company_id = public.requesting_user_company_id())
  WITH CHECK (
    ordering_company_id = public.requesting_user_company_id()
    AND receiving_company_id = receiving_company_id  -- 書き換え防止
  );

-- purchase_orders: DELETE（発注元のみ）
CREATE POLICY purchase_orders_delete ON purchase_orders
  FOR DELETE USING (
    ordering_company_id = public.requesting_user_company_id()
  );

-- purchase_order_items: 親POの権限に従う
CREATE POLICY purchase_order_items_select ON purchase_order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_id
      AND (po.ordering_company_id = public.requesting_user_company_id()
           OR po.receiving_company_id = public.requesting_user_company_id())
    )
  );

CREATE POLICY purchase_order_items_insert ON purchase_order_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_id
      AND po.ordering_company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY purchase_order_items_update ON purchase_order_items
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_id
      AND po.ordering_company_id = public.requesting_user_company_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_id
      AND po.ordering_company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY purchase_order_items_delete ON purchase_order_items
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_id
      AND po.ordering_company_id = public.requesting_user_company_id()
    )
  );
```

**検証:** RLSが効いていること — 他社データへのSELECT/UPDATE/DELETE拒否テスト

### Step 4: 発注書番号生成RPC（同時実行安全）

**ファイル:** `supabase/migrations/20260317100003_create_generate_order_number_rpc.sql`

```sql
CREATE OR REPLACE FUNCTION generate_order_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  prefix TEXT;
  seq INT;
  result TEXT;
BEGIN
  prefix := 'PO-' || to_char(NOW(), 'YYYYMM') || '-';
  -- 月単位のアドバイザリロックで同時採番の重複を防ぐ
  PERFORM pg_advisory_xact_lock(hashtext(prefix));
  SELECT COALESCE(MAX(
    CAST(SUBSTRING(order_number FROM LENGTH(prefix) + 1) AS INT)
  ), 0) + 1
  INTO seq
  FROM purchase_orders
  WHERE order_number LIKE prefix || '%';
  result := prefix || LPAD(seq::TEXT, 5, '0');
  RETURN result;
END;
$$;
```

**検証:** 同一月内での連番生成テスト（手動で複数回呼び出して重複しないこと）

### Step 5: TypeScript型定義 + db:generate-types

**src/types/domain.ts に追加:**

```typescript
// === Purchase Order Types ===

export type PurchaseOrderStatus = 'draft' | 'sent' | 'approved' | 'rejected' | 'completed' | 'cancelled'

export interface PurchaseOrder {
  id: string
  orderNumber: string
  applicationId: string
  projectId: string
  orderingCompanyId: string
  receivingCompanyId: string
  createdByUserId: string
  title: string
  description: string | null
  workLocation: string | null
  workPeriodStart: Date | null
  workPeriodEnd: Date | null
  paymentTerms: string | null
  deliveryConditions: string | null
  specialConditions: string | null
  subtotalAmount: number
  taxAmount: number
  totalAmount: number
  status: PurchaseOrderStatus
  sentAt: Date | null
  approvedAt: Date | null
  approvedByUserId: string | null
  rejectionReason: string | null
  pdfUrl: string | null
  createdAt: Date
  updatedAt: Date
}

export interface PurchaseOrderItem {
  id: string
  purchaseOrderId: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
  taxRate: number
  amount: number
  sortOrder: number
  createdAt: Date
  updatedAt: Date
}

// 作成DTO
export interface CreatePurchaseOrderInput {
  applicationId: string
  title: string
  description?: string
  workLocation?: string
  workPeriodStart?: string  // ISO date
  workPeriodEnd?: string
  paymentTerms?: string
  deliveryConditions?: string
  specialConditions?: string
  items: CreatePurchaseOrderItemInput[]
}

export interface CreatePurchaseOrderItemInput {
  description: string
  quantity: number
  unit: string
  unitPrice: number
  taxRate: number
  sortOrder?: number
}

// 更新DTO
export interface UpdatePurchaseOrderInput {
  title?: string
  description?: string
  workLocation?: string
  workPeriodStart?: string
  workPeriodEnd?: string
  paymentTerms?: string
  deliveryConditions?: string
  specialConditions?: string
  items?: CreatePurchaseOrderItemInput[]  // 一括置換
  updatedAt: string  // 楽観ロック用
}
```

**NotificationType に追加:**
```typescript
| 'purchase_order_sent'
| 'purchase_order_approved'
| 'purchase_order_rejected'
| 'purchase_order_cancelled'
```

**db:generate-types 実行:**
```bash
npm run db:generate-types
```

**検証:** `src/types/database.ts` に purchase_orders / purchase_order_items の型が生成されること

**コミットポイント:** Step 5完了後にコミット。マイグレーション適用・型生成・CHECK制約テストまで確認。

## テスト計画

- マイグレーション適用が `supabase db reset` で成功すること
- CHECK制約テスト: 不正status値、負の金額、不正税率でINSERT失敗
- RLSポリシー: 他社データへのSELECT/UPDATE/DELETE拒否
- `generate_order_number()` が月別連番を正しく生成、同時呼び出しで重複しないこと
- `db:generate-types` で database.ts が正しく更新されること
