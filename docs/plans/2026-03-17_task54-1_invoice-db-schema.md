# タスク54-1: インボイスDBスキーマ & 型定義

> 親Plan: `docs/plans/2026-03-17_task54-invoice-billing.md`

## 背景/目的

インボイス対応請求書発行機能のデータ基盤を構築する。
companies テーブルへの登録番号・採番カラム追加、請求書・明細・入金記録テーブルの新規作成、
TypeScript型定義の追加を行う。

## 非ゴール

- APIエンドポイントの実装（54-2, 54-3）
- UI実装（54-4）
- PDF生成ロジック（54-3）

## 前提条件・制約

- 既存の companies テーブルに `invoice_registration_number` と `last_invoice_seq` を追加
- **全ID・FKは TEXT型**（現行 prefix ID 方針に準拠。`src/lib/id.ts` の `ID_PREFIXES` に追加）
- 金額は全て円単位の **BIGINT**（task53 と統一）
- DB操作は `createAdminClient()`（service_role）経由。RLS は設定するが、認可は API 側で行う
- タスク53の orders テーブルは未作成 → order_id は nullable TEXT（FK なし）

## 設計方針

### マイグレーション1: companies テーブル拡張

```sql
ALTER TABLE companies
  ADD COLUMN invoice_registration_number TEXT,
  ADD COLUMN last_invoice_seq BIGINT NOT NULL DEFAULT 0;

-- T+13桁のバリデーション（CHECK制約）
ALTER TABLE companies
  ADD CONSTRAINT chk_invoice_registration_number
  CHECK (invoice_registration_number IS NULL OR invoice_registration_number ~ '^T\d{13}$');

CREATE INDEX idx_companies_invoice_reg_number
  ON companies(invoice_registration_number)
  WHERE invoice_registration_number IS NOT NULL;
```

### マイグレーション2: invoices, invoice_items, payment_records テーブル

```sql
CREATE TABLE invoices (
  id TEXT PRIMARY KEY,  -- inv_xxx
  company_id TEXT NOT NULL REFERENCES companies(id),
  client_company_id TEXT REFERENCES companies(id),
  client_name TEXT NOT NULL,
  client_address TEXT,
  project_id TEXT REFERENCES projects(id),
  order_id TEXT,  -- task53連携用。FK化は後日
  invoice_number TEXT NOT NULL,
  issue_date DATE NOT NULL,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'issued', 'payment_confirmed', 'cancelled')),
  subtotal_amount BIGINT NOT NULL DEFAULT 0,
  tax_amount_8 BIGINT NOT NULL DEFAULT 0,
  tax_amount_10 BIGINT NOT NULL DEFAULT 0,
  total_amount BIGINT NOT NULL DEFAULT 0,
  notes TEXT,
  pdf_url TEXT,
  -- 発行時スナップショット（issued以降はこれらを正とする）
  issuer_name TEXT,
  issuer_address TEXT,
  issuer_registration_number TEXT,
  client_name_snapshot TEXT,
  client_address_snapshot TEXT,
  issued_at TIMESTAMPTZ,
  payment_confirmed_at TIMESTAMPTZ,
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(company_id, invoice_number)
);

CREATE TABLE invoice_items (
  id TEXT PRIMARY KEY,  -- invitm_xxx
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  unit TEXT,
  unit_price BIGINT NOT NULL,
  tax_rate INT NOT NULL DEFAULT 10 CHECK (tax_rate IN (8, 10)),
  amount BIGINT NOT NULL,  -- floor(quantity * unit_price)
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE payment_records (
  id TEXT PRIMARY KEY,  -- pymnt_xxx
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL,
  payment_date DATE NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer'
    CHECK (payment_method IN ('bank_transfer', 'cash', 'other')),
  notes TEXT,
  recorded_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- インデックス
CREATE INDEX idx_invoices_company_id ON invoices(company_id);
CREATE INDEX idx_invoices_status ON invoices(status);
CREATE INDEX idx_invoices_issue_date ON invoices(issue_date);
CREATE INDEX idx_invoice_items_invoice_id ON invoice_items(invoice_id);
CREATE INDEX idx_payment_records_invoice_id ON payment_records(invoice_id);

-- updated_at トリガー（既存パターンに合わせる）
CREATE TRIGGER set_invoices_updated_at
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

### RLSポリシー

API側で `createAdminClient()` を使用するため、RLS は安全網として設定。
既存の badge 系テーブルと同様のパターン。

```sql
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_records ENABLE ROW LEVEL SECURITY;

-- service_role はRLSバイパスのため、ポリシーは anon/authenticated 用
-- invoices
CREATE POLICY invoices_select ON invoices FOR SELECT
  USING (company_id = public.requesting_user_company_id());
CREATE POLICY invoices_insert ON invoices FOR INSERT
  WITH CHECK (company_id = public.requesting_user_company_id());
CREATE POLICY invoices_update ON invoices FOR UPDATE
  USING (company_id = public.requesting_user_company_id() AND status = 'draft')
  WITH CHECK (company_id = public.requesting_user_company_id() AND status = 'draft');
CREATE POLICY invoices_delete ON invoices FOR DELETE
  USING (company_id = public.requesting_user_company_id() AND status = 'draft');

-- invoice_items / payment_records は service_role 経由のみ想定
-- anon ポリシーは最低限（親invoice経由の参照のみ）
```

### ID_PREFIXES への追加

`src/lib/id.ts` の `ID_PREFIXES` に以下を追加:
```typescript
invoice: 'inv',
invoiceItem: 'invitm',
paymentRecord: 'pymnt',
```

### TypeScript型定義

`src/types/domain.ts` に以下を追加:
- `InvoiceStatus = 'draft' | 'issued' | 'payment_confirmed' | 'cancelled'`
- `PaymentMethod = 'bank_transfer' | 'cash' | 'other'`
- `Invoice` インターフェース（スナップショット列含む）
- `InvoiceItem` インターフェース
- `PaymentRecord` インターフェース

## 影響範囲

- `supabase/migrations/` — 新規マイグレーション2ファイル
- `src/lib/id.ts` — ID_PREFIXES に3エントリ追加
- `src/types/domain.ts` — 型追加
- `src/types/database.ts` — 再生成（`supabase gen types`）

## 実装ステップ

1. **マイグレーション: companies テーブル拡張**
   - `invoice_registration_number` カラム追加（nullable, CHECK制約: T+13桁）
   - `last_invoice_seq BIGINT NOT NULL DEFAULT 0` カラム追加
   - インデックス追加
   - → コミットポイント

2. **マイグレーション: invoices, invoice_items, payment_records テーブル作成**
   - 3テーブル作成（上記SQL）
   - CHECK制約（ステータス、税率、支払方法）
   - UNIQUE(company_id, invoice_number)
   - インデックス
   - updated_at トリガー
   - RLS ENABLE + ポリシー設定（UPDATE には USING + WITH CHECK 両方）
   - → コミットポイント

3. **ID_PREFIXES + TypeScript型定義追加**
   - `src/lib/id.ts` に invoice, invoiceItem, paymentRecord を追加
   - `src/types/domain.ts` に InvoiceStatus, PaymentMethod, Invoice, InvoiceItem, PaymentRecord を追加
   - `supabase gen types typescript` で database.ts 再生成
   - `tsc --noEmit` で型チェック通過確認
   - → コミットポイント

## テスト計画

- マイグレーションの適用確認（`supabase db reset`）
- CHECK制約の動作確認（無効な登録番号でINSERT → エラー、無効な税率 → エラー）
- RLSポリシーの動作確認（UPDATE の WITH CHECK 含む）
- UNIQUE(company_id, invoice_number) の重複拒否確認
- 型定義のコンパイル確認（`tsc --noEmit`）

## リスク

- companies テーブルへのALTER TABLE: 既存データに影響なし（nullable + DEFAULT 0 カラム追加のみ）
- 既存マイグレーションとの順序依存: タイムスタンプで自然に解決
- RLSの再帰問題: `requesting_user_company_id()` は SECURITY DEFINER で既に対策済み（lessons.md参照）
