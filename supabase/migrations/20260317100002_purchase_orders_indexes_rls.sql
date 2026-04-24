-- Migration 53-1c: Indexes and RLS for purchase order tables

CREATE INDEX idx_purchase_orders_application_id ON purchase_orders(application_id);
CREATE INDEX idx_purchase_orders_ordering_company_id ON purchase_orders(ordering_company_id);
CREATE INDEX idx_purchase_orders_receiving_company_id ON purchase_orders(receiving_company_id);
CREATE INDEX idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX idx_purchase_order_items_purchase_order_id ON purchase_order_items(purchase_order_id);

ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "purchase_orders_select" ON purchase_orders
  FOR SELECT USING (
    ordering_company_id = public.requesting_user_company_id()
    OR receiving_company_id = public.requesting_user_company_id()
  );

CREATE POLICY "purchase_orders_insert" ON purchase_orders
  FOR INSERT WITH CHECK (
    ordering_company_id = public.requesting_user_company_id()
  );

CREATE POLICY "purchase_orders_update" ON purchase_orders
  FOR UPDATE USING (
    ordering_company_id = public.requesting_user_company_id()
  ) WITH CHECK (
    ordering_company_id = public.requesting_user_company_id()
  );

CREATE POLICY "purchase_orders_delete" ON purchase_orders
  FOR DELETE USING (
    ordering_company_id = public.requesting_user_company_id()
  );

CREATE POLICY "purchase_order_items_select" ON purchase_order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND (
          po.ordering_company_id = public.requesting_user_company_id()
          OR po.receiving_company_id = public.requesting_user_company_id()
        )
    )
  );

CREATE POLICY "purchase_order_items_insert" ON purchase_order_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1
      FROM purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND po.ordering_company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY "purchase_order_items_update" ON purchase_order_items
  FOR UPDATE USING (
    EXISTS (
      SELECT 1
      FROM purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND po.ordering_company_id = public.requesting_user_company_id()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1
      FROM purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND po.ordering_company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY "purchase_order_items_delete" ON purchase_order_items
  FOR DELETE USING (
    EXISTS (
      SELECT 1
      FROM purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND po.ordering_company_id = public.requesting_user_company_id()
    )
  );
