-- Migration 53-1d: Create purchase order number generator

CREATE OR REPLACE FUNCTION public.generate_order_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  prefix TEXT;
  seq INT;
BEGIN
  prefix := 'PO-' || to_char(NOW(), 'YYYYMM') || '-';

  PERFORM pg_advisory_xact_lock(hashtext(prefix));

  SELECT COALESCE(
    MAX(CAST(SUBSTRING(order_number FROM LENGTH(prefix) + 1) AS INT)),
    0
  ) + 1
  INTO seq
  FROM purchase_orders
  WHERE order_number LIKE prefix || '%';

  RETURN prefix || LPAD(seq::TEXT, 5, '0');
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_order_number() TO authenticated;
