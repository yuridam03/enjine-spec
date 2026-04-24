DROP FUNCTION IF EXISTS public.create_company_and_assign_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.create_company_and_assign_admin(
  p_name TEXT,
  p_address TEXT,
  p_contact_info TEXT,
  p_referral_code TEXT,
  p_user_id TEXT,
  p_postal_code TEXT DEFAULT NULL,
  p_prefecture TEXT DEFAULT NULL,
  p_city TEXT DEFAULT NULL,
  p_street_address TEXT DEFAULT NULL,
  p_building TEXT DEFAULT NULL,
  p_contact_phone TEXT DEFAULT NULL,
  p_contact_email TEXT DEFAULT NULL,
  p_contact_person TEXT DEFAULT NULL,
  p_contact_notes TEXT DEFAULT NULL,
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
  SELECT company_id INTO v_user_company_id
  FROM users WHERE id = p_user_id;

  IF v_user_company_id IS NOT NULL THEN
    RAISE EXCEPTION 'User already belongs to a company';
  END IF;

  INSERT INTO companies (
    name,
    address,
    contact_info,
    postal_code,
    prefecture,
    city,
    street_address,
    building,
    contact_phone,
    contact_email,
    contact_person,
    contact_notes,
    construction_license_number,
    strengths,
    specialties,
    referral_code
  ) VALUES (
    p_name,
    p_address,
    p_contact_info,
    p_postal_code,
    p_prefecture,
    p_city,
    p_street_address,
    p_building,
    p_contact_phone,
    p_contact_email,
    p_contact_person,
    p_contact_notes,
    p_construction_license_number,
    p_strengths,
    p_specialties,
    p_referral_code
  )
  RETURNING * INTO v_company;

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

REVOKE EXECUTE ON FUNCTION public.create_company_and_assign_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_company_and_assign_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_company_and_assign_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.create_company_and_assign_admin(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
