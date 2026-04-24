-- RPC function: Atomic company creation + user admin assignment
CREATE OR REPLACE FUNCTION public.create_company_and_assign_admin(
  p_name TEXT,
  p_address TEXT,
  p_contact_info TEXT,
  p_referral_code TEXT,
  p_user_id TEXT,
  p_construction_license_number TEXT DEFAULT NULL,
  p_strengths TEXT DEFAULT NULL,
  p_specialties TEXT DEFAULT NULL
)
RETURNS SETOF companies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company companies;
  v_user_company_id TEXT;
BEGIN
  -- Check user is not already assigned to a company
  SELECT company_id INTO v_user_company_id
  FROM users WHERE id = p_user_id;

  IF v_user_company_id IS NOT NULL THEN
    RAISE EXCEPTION 'User already belongs to a company';
  END IF;

  -- Create company
  INSERT INTO companies (
    name, address, contact_info,
    construction_license_number, strengths, specialties,
    referral_code
  ) VALUES (
    p_name, p_address, p_contact_info,
    p_construction_license_number, p_strengths, p_specialties,
    p_referral_code
  )
  RETURNING * INTO v_company;

  -- Assign user as admin
  UPDATE users
  SET company_id = v_company.id,
      role = 'admin',
      updated_at = NOW()
  WHERE id = p_user_id
    AND company_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Failed to assign user to company';
  END IF;

  RETURN NEXT v_company;
END;
$$;

-- Restrict execution to service_role only
REVOKE EXECUTE ON FUNCTION public.create_company_and_assign_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_company_and_assign_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_company_and_assign_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.create_company_and_assign_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
