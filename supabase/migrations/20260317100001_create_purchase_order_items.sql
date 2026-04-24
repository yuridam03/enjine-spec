-- Migration 53-1b: Create purchase_order_items table
-- Depends on: purchase_orders

CREATE TABLE purchase_order_items (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('poi')
    CHECK (id ~ '^poi_[A-Za-z0-9]{22}$'),
  purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT '式',
  unit_price BIGINT NOT NULL DEFAULT 0,
  tax_rate NUMERIC(4,2) NOT NULL DEFAULT 10.00,
  amount BIGINT NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_poi_quantity_positive
    CHECK (quantity > 0),
  CONSTRAINT chk_poi_unit_price_non_negative
    CHECK (unit_price >= 0),
  CONSTRAINT chk_poi_amount_non_negative
    CHECK (amount >= 0),
  CONSTRAINT chk_poi_tax_rate
    CHECK (tax_rate IN (8.00, 10.00))
);

CREATE TRIGGER set_purchase_order_items_updated_at
  BEFORE UPDATE ON purchase_order_items
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
