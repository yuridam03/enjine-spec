-- Migration 0: Create updated_at trigger function
-- This function is used by migrations 1-6 to auto-update the updated_at column.

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Generate Stripe-style prefixed IDs: {prefix}_{base62_22chars}
CREATE OR REPLACE FUNCTION generate_prefixed_id(prefix TEXT)
RETURNS TEXT AS $$
DECLARE
  chars TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  result TEXT := prefix || '_';
  i INT;
BEGIN
  FOR i IN 1..22 LOOP
    result := result || substr(chars, floor(random() * 62)::int + 1, 1);
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql VOLATILE;
