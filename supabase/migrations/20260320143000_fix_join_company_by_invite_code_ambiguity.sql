-- Fix ambiguous company_id references inside join_company_by_invite_code.
-- RETURNS TABLE output column names shadow unqualified references in PL/pgSQL.

CREATE OR REPLACE FUNCTION public.join_company_by_invite_code(
  p_invite_code TEXT,
  p_user_id TEXT
)
RETURNS TABLE(company_id TEXT, company_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_id TEXT;
  v_company_name TEXT;
  v_user_company_id TEXT;
BEGIN
  SELECT u.company_id INTO v_user_company_id
  FROM users u
  WHERE u.id = p_user_id;

  IF v_user_company_id IS NOT NULL THEN
    RAISE EXCEPTION 'USER_ALREADY_IN_COMPANY';
  END IF;

  SELECT c.id, c.name INTO v_company_id, v_company_name
  FROM companies c
  WHERE c.referral_code = p_invite_code;

  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_INVITE_CODE';
  END IF;

  UPDATE users AS u
  SET company_id = v_company_id,
      role = 'member',
      updated_at = NOW()
  WHERE u.id = p_user_id
    AND u.company_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FAILED_TO_JOIN';
  END IF;

  RETURN QUERY
  SELECT v_company_id AS company_id, v_company_name AS company_name;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.join_company_by_invite_code FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.join_company_by_invite_code FROM anon;
REVOKE EXECUTE ON FUNCTION public.join_company_by_invite_code FROM authenticated;
GRANT EXECUTE ON FUNCTION public.join_company_by_invite_code TO service_role;
