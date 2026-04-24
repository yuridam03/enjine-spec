-- Atomic referral count increment + badge update
CREATE OR REPLACE FUNCTION increment_referral_count(p_company_id TEXT)
RETURNS TABLE(referral_count INT, referral_badge TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  UPDATE companies
  SET
    referral_count = companies.referral_count + 1,
    referral_badge = CASE
      WHEN companies.referral_count + 1 >= 30 THEN 'gold'
      WHEN companies.referral_count + 1 >= 10 THEN 'silver'
      WHEN companies.referral_count + 1 >= 3 THEN 'bronze'
      ELSE NULL
    END,
    updated_at = NOW()
  WHERE id = p_company_id
  RETURNING companies.referral_count, companies.referral_badge;
END;
$$;
