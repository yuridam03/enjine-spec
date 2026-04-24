-- Migration 53-1a: Create purchase_orders table
-- Depends on: companies, users, projects, applications

CREATE TABLE purchase_orders (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('po')
    CHECK (id ~ '^po_[A-Za-z0-9]{22}$'),
  order_number TEXT UNIQUE NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  project_id TEXT NOT NULL REFERENCES projects(id),
  ordering_company_id TEXT NOT NULL REFERENCES companies(id),
  receiving_company_id TEXT NOT NULL REFERENCES companies(id),
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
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
  approved_by_user_id TEXT REFERENCES users(id),
  rejection_reason TEXT,
  pdf_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_po_order_number_format
    CHECK (order_number ~ '^PO-[0-9]{6}-[0-9]{5}$'),
  CONSTRAINT chk_po_status
    CHECK (status IN ('draft', 'sent', 'approved', 'rejected', 'completed', 'cancelled')),
  CONSTRAINT chk_po_amounts_non_negative
    CHECK (subtotal_amount >= 0 AND tax_amount >= 0 AND total_amount >= 0),
  CONSTRAINT chk_po_work_period
    CHECK (
      work_period_start IS NULL
      OR work_period_end IS NULL
      OR work_period_start <= work_period_end
    ),
  CONSTRAINT chk_po_companies_distinct
    CHECK (ordering_company_id <> receiving_company_id)
);

CREATE OR REPLACE FUNCTION protect_purchase_order_locked_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.order_number IS DISTINCT FROM OLD.order_number
     OR NEW.application_id IS DISTINCT FROM OLD.application_id
     OR NEW.project_id IS DISTINCT FROM OLD.project_id
     OR NEW.ordering_company_id IS DISTINCT FROM OLD.ordering_company_id
     OR NEW.receiving_company_id IS DISTINCT FROM OLD.receiving_company_id
     OR NEW.created_by_user_id IS DISTINCT FROM OLD.created_by_user_id THEN
    RAISE EXCEPTION 'purchase order locked fields cannot be changed';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER protect_purchase_orders_locked_fields
  BEFORE UPDATE ON purchase_orders
  FOR EACH ROW
  EXECUTE FUNCTION protect_purchase_order_locked_fields();

CREATE TRIGGER set_purchase_orders_updated_at
  BEFORE UPDATE ON purchase_orders
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
