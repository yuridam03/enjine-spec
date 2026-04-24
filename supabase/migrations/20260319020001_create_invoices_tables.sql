-- Migration 54-1b: Create invoices, invoice_items, and payment_records tables

CREATE TABLE invoices (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('inv')
    CHECK (id ~ '^inv_[A-Za-z0-9]{22}$'),
  company_id TEXT NOT NULL REFERENCES companies(id),
  client_company_id TEXT REFERENCES companies(id),
  client_name TEXT NOT NULL,
  client_address TEXT,
  project_id TEXT REFERENCES projects(id),
  order_id TEXT,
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
  CONSTRAINT invoices_company_invoice_number_key UNIQUE (company_id, invoice_number),
  CONSTRAINT chk_invoices_amounts_non_negative
    CHECK (
      subtotal_amount >= 0
      AND tax_amount_8 >= 0
      AND tax_amount_10 >= 0
      AND total_amount >= 0
    )
);

CREATE TABLE invoice_items (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('invitm')
    CHECK (id ~ '^invitm_[A-Za-z0-9]{22}$'),
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  unit TEXT,
  unit_price BIGINT NOT NULL,
  tax_rate INT NOT NULL DEFAULT 10 CHECK (tax_rate IN (8, 10)),
  amount BIGINT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_invoice_items_quantity_positive CHECK (quantity > 0),
  CONSTRAINT chk_invoice_items_amounts_non_negative CHECK (unit_price >= 0 AND amount >= 0)
);

CREATE TABLE payment_records (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('pymnt')
    CHECK (id ~ '^pymnt_[A-Za-z0-9]{22}$'),
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL,
  payment_date DATE NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer'
    CHECK (payment_method IN ('bank_transfer', 'cash', 'other')),
  notes TEXT,
  recorded_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_payment_records_amount_non_negative CHECK (amount >= 0)
);

CREATE INDEX idx_invoices_company_id ON invoices(company_id);
CREATE INDEX idx_invoices_status ON invoices(status);
CREATE INDEX idx_invoices_issue_date ON invoices(issue_date);
CREATE INDEX idx_invoice_items_invoice_id ON invoice_items(invoice_id);
CREATE INDEX idx_payment_records_invoice_id ON payment_records(invoice_id);

CREATE TRIGGER set_invoices_updated_at
  BEFORE UPDATE ON invoices
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY invoices_select ON invoices
  FOR SELECT USING (
    company_id = public.requesting_user_company_id()
  );

CREATE POLICY invoices_insert ON invoices
  FOR INSERT WITH CHECK (
    company_id = public.requesting_user_company_id()
  );

CREATE POLICY invoices_update ON invoices
  FOR UPDATE USING (
    company_id = public.requesting_user_company_id()
    AND status = 'draft'
  ) WITH CHECK (
    company_id = public.requesting_user_company_id()
    AND status = 'draft'
  );

CREATE POLICY invoices_delete ON invoices
  FOR DELETE USING (
    company_id = public.requesting_user_company_id()
    AND status = 'draft'
  );

CREATE POLICY invoice_items_select ON invoice_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = invoice_items.invoice_id
        AND i.company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY invoice_items_insert ON invoice_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = invoice_items.invoice_id
        AND i.company_id = public.requesting_user_company_id()
        AND i.status = 'draft'
    )
  );

CREATE POLICY invoice_items_update ON invoice_items
  FOR UPDATE USING (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = invoice_items.invoice_id
        AND i.company_id = public.requesting_user_company_id()
        AND i.status = 'draft'
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = invoice_items.invoice_id
        AND i.company_id = public.requesting_user_company_id()
        AND i.status = 'draft'
    )
  );

CREATE POLICY invoice_items_delete ON invoice_items
  FOR DELETE USING (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = invoice_items.invoice_id
        AND i.company_id = public.requesting_user_company_id()
        AND i.status = 'draft'
    )
  );

CREATE POLICY payment_records_select ON payment_records
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = payment_records.invoice_id
        AND i.company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY payment_records_insert ON payment_records
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = payment_records.invoice_id
        AND i.company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY payment_records_update ON payment_records
  FOR UPDATE USING (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = payment_records.invoice_id
        AND i.company_id = public.requesting_user_company_id()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = payment_records.invoice_id
        AND i.company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY payment_records_delete ON payment_records
  FOR DELETE USING (
    EXISTS (
      SELECT 1
      FROM invoices i
      WHERE i.id = payment_records.invoice_id
        AND i.company_id = public.requesting_user_company_id()
    )
  );
