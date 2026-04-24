CREATE OR REPLACE FUNCTION public.generate_invoice_number(p_company_id TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next_seq BIGINT;
BEGIN
  SELECT last_invoice_seq
  INTO v_next_seq
  FROM companies
  WHERE id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'company not found';
  END IF;

  v_next_seq := v_next_seq + 1;

  UPDATE companies
  SET last_invoice_seq = v_next_seq
  WHERE id = p_company_id;

  RETURN 'INV-' || LPAD(v_next_seq::TEXT, 5, '0');
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_invoice_number(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.replace_invoice_draft(
  p_invoice_id TEXT,
  p_updated_at TIMESTAMPTZ,
  p_client_company_id TEXT,
  p_client_name TEXT,
  p_client_address TEXT,
  p_project_id TEXT,
  p_order_id TEXT,
  p_issue_date DATE,
  p_due_date DATE,
  p_notes TEXT,
  p_subtotal_amount BIGINT,
  p_tax_amount_8 BIGINT,
  p_tax_amount_10 BIGINT,
  p_total_amount BIGINT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_invoice invoices%ROWTYPE;
  v_items JSONB := COALESCE(p_items, '[]'::JSONB);
BEGIN
  UPDATE invoices
  SET
    client_company_id = p_client_company_id,
    client_name = p_client_name,
    client_address = p_client_address,
    project_id = p_project_id,
    order_id = p_order_id,
    issue_date = p_issue_date,
    due_date = p_due_date,
    notes = p_notes,
    subtotal_amount = p_subtotal_amount,
    tax_amount_8 = p_tax_amount_8,
    tax_amount_10 = p_tax_amount_10,
    total_amount = p_total_amount
  WHERE id = p_invoice_id
    AND updated_at = p_updated_at
    AND status = 'draft'
  RETURNING * INTO v_invoice;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  DELETE FROM invoice_items
  WHERE invoice_id = p_invoice_id;

  INSERT INTO invoice_items (
    invoice_id,
    description,
    quantity,
    unit,
    unit_price,
    tax_rate,
    amount,
    sort_order
  )
  SELECT
    p_invoice_id,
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
    tax_rate INT,
    amount BIGINT,
    sort_order INT
  );

  RETURN jsonb_build_object(
    'invoice',
    to_jsonb(v_invoice),
    'items',
    COALESCE(
      (
        SELECT jsonb_agg(to_jsonb(item) ORDER BY item.sort_order)
        FROM invoice_items item
        WHERE item.invoice_id = p_invoice_id
      ),
      '[]'::JSONB
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.replace_invoice_draft(
  TEXT,
  TIMESTAMPTZ,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  DATE,
  DATE,
  TEXT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  JSONB
) TO authenticated;
