ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS payment_information TEXT;

CREATE OR REPLACE FUNCTION public.replace_purchase_order_draft(
  p_purchase_order_id TEXT,
  p_updated_at TIMESTAMPTZ,
  p_title TEXT,
  p_description TEXT,
  p_work_location TEXT,
  p_work_period_start DATE,
  p_work_period_end DATE,
  p_payment_terms TEXT,
  p_payment_information TEXT,
  p_delivery_conditions TEXT,
  p_special_conditions TEXT,
  p_subtotal_amount BIGINT,
  p_tax_amount BIGINT,
  p_total_amount BIGINT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_purchase_order purchase_orders%ROWTYPE;
  v_items JSONB := COALESCE(p_items, '[]'::JSONB);
BEGIN
  UPDATE purchase_orders
  SET
    title = p_title,
    description = p_description,
    work_location = p_work_location,
    work_period_start = p_work_period_start,
    work_period_end = p_work_period_end,
    payment_terms = p_payment_terms,
    payment_information = p_payment_information,
    delivery_conditions = p_delivery_conditions,
    special_conditions = p_special_conditions,
    subtotal_amount = p_subtotal_amount,
    tax_amount = p_tax_amount,
    total_amount = p_total_amount
  WHERE id = p_purchase_order_id
    AND updated_at = p_updated_at
    AND status = 'draft'
  RETURNING * INTO v_purchase_order;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  DELETE FROM purchase_order_items
  WHERE purchase_order_id = p_purchase_order_id;

  INSERT INTO purchase_order_items (
    purchase_order_id,
    description,
    quantity,
    unit,
    unit_price,
    tax_rate,
    amount,
    sort_order
  )
  SELECT
    p_purchase_order_id,
    item.description,
    item.quantity,
    item.unit,
    item.unit_price,
    item.tax_rate,
    item.amount,
    item.sort_order
  FROM jsonb_to_recordset(v_items) AS item(
    description TEXT,
    quantity NUMERIC(10,2),
    unit TEXT,
    unit_price BIGINT,
    tax_rate NUMERIC(4,2),
    amount BIGINT,
    sort_order INT
  );

  RETURN jsonb_build_object(
    'purchase_order',
    to_jsonb(v_purchase_order),
    'items',
    COALESCE(
      (
        SELECT jsonb_agg(to_jsonb(item) ORDER BY item.sort_order)
        FROM purchase_order_items item
        WHERE item.purchase_order_id = p_purchase_order_id
      ),
      '[]'::JSONB
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.replace_purchase_order_draft(
  TEXT,
  TIMESTAMPTZ,
  TEXT,
  TEXT,
  TEXT,
  DATE,
  DATE,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  BIGINT,
  BIGINT,
  BIGINT,
  JSONB
) TO authenticated;
