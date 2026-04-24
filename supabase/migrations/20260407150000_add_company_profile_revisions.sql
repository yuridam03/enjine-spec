ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS profile_base_hash text;

CREATE OR REPLACE FUNCTION public.compute_company_profile_base_hash(
  p_name text,
  p_postal_code text,
  p_prefecture text,
  p_city text,
  p_street_address text,
  p_building text,
  p_contact_phone text,
  p_contact_email text,
  p_contact_person text,
  p_contact_notes text,
  p_construction_license_number text,
  p_invoice_registration_number text,
  p_website_url text,
  p_instagram_url text,
  p_x_url text,
  p_facebook_url text,
  p_capital_amount bigint,
  p_founded_year integer,
  p_employee_count integer,
  p_service_area_prefectures text[],
  p_business_category_large_codes text[],
  p_business_category_small_codes text[],
  p_specialties text,
  p_strengths text
) RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT md5(
    concat_ws(
      '|',
      coalesce(p_name, ''),
      coalesce(p_postal_code, ''),
      coalesce(p_prefecture, ''),
      coalesce(p_city, ''),
      coalesce(p_street_address, ''),
      coalesce(p_building, ''),
      coalesce(p_contact_phone, ''),
      coalesce(p_contact_email, ''),
      coalesce(p_contact_person, ''),
      coalesce(p_contact_notes, ''),
      coalesce(p_construction_license_number, ''),
      coalesce(p_invoice_registration_number, ''),
      coalesce(p_website_url, ''),
      coalesce(p_instagram_url, ''),
      coalesce(p_x_url, ''),
      coalesce(p_facebook_url, ''),
      coalesce(p_capital_amount::text, ''),
      coalesce(p_founded_year::text, ''),
      coalesce(p_employee_count::text, ''),
      coalesce(array_to_json(coalesce(p_service_area_prefectures, '{}'::text[]))::text, '[]'),
      coalesce(array_to_json(coalesce(p_business_category_large_codes, '{}'::text[]))::text, '[]'),
      coalesce(array_to_json(coalesce(p_business_category_small_codes, '{}'::text[]))::text, '[]'),
      coalesce(p_specialties, ''),
      coalesce(p_strengths, '')
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.companies_set_profile_base_hash()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.profile_base_hash := public.compute_company_profile_base_hash(
    NEW.name,
    NEW.postal_code,
    NEW.prefecture,
    NEW.city,
    NEW.street_address,
    NEW.building,
    NEW.contact_phone,
    NEW.contact_email,
    NEW.contact_person,
    NEW.contact_notes,
    NEW.construction_license_number,
    NEW.invoice_registration_number,
    NEW.website_url,
    NEW.instagram_url,
    NEW.x_url,
    NEW.facebook_url,
    NEW.capital_amount,
    NEW.founded_year,
    NEW.employee_count,
    NEW.service_area_prefectures,
    NEW.business_category_large_codes,
    NEW.business_category_small_codes,
    NEW.specialties,
    NEW.strengths
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS companies_set_profile_base_hash_trigger ON companies;

CREATE TRIGGER companies_set_profile_base_hash_trigger
BEFORE INSERT OR UPDATE ON companies
FOR EACH ROW
EXECUTE FUNCTION public.companies_set_profile_base_hash();

UPDATE companies
SET profile_base_hash = public.compute_company_profile_base_hash(
  name,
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
  invoice_registration_number,
  website_url,
  instagram_url,
  x_url,
  facebook_url,
  capital_amount,
  founded_year,
  employee_count,
  service_area_prefectures,
  business_category_large_codes,
  business_category_small_codes,
  specialties,
  strengths
)
WHERE profile_base_hash IS NULL;

ALTER TABLE companies
  ALTER COLUMN profile_base_hash SET NOT NULL;

CREATE TABLE IF NOT EXISTS company_profile_revisions (
  id text PRIMARY KEY DEFAULT ('cpr_' || replace(gen_random_uuid()::text, '-', '')),
  company_id text NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  requested_by_user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status text NOT NULL CHECK (status IN ('pending_review', 'approved', 'rejected')),
  changed_fields text[] NOT NULL DEFAULT '{}'::text[],
  diff_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  proposed_profile_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  revision_version bigint NOT NULL DEFAULT 1,
  overlay_dismissed_at timestamptz,
  editable_snapshot_version text NOT NULL,
  profile_base_hash text NOT NULL,
  reviewed_by_admin_id text REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS company_profile_revisions_pending_company_idx
  ON company_profile_revisions(company_id)
  WHERE status = 'pending_review';

CREATE INDEX IF NOT EXISTS company_profile_revisions_status_created_at_idx
  ON company_profile_revisions(status, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS company_profile_revisions_company_created_at_idx
  ON company_profile_revisions(company_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS company_profile_revisions_proposed_name_idx
  ON company_profile_revisions ((proposed_profile_json->>'name'));

CREATE OR REPLACE FUNCTION public.approve_company_profile_revision(
  p_revision_id text,
  p_admin_user_id text,
  p_review_snapshot_version text
) RETURNS TABLE (
  revision_id text,
  company_id text,
  company_name text,
  company_status text,
  revision_status text,
  company_profile_base_hash text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_revision company_profile_revisions%ROWTYPE;
  v_company companies%ROWTYPE;
  v_payload jsonb;
  v_expected_snapshot_version text;
BEGIN
  SELECT *
  INTO v_revision
  FROM company_profile_revisions
  WHERE id = p_revision_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'company_profile_revision_not_found';
  END IF;

  IF v_revision.status <> 'pending_review' THEN
    RAISE EXCEPTION 'company_profile_revision_not_pending';
  END IF;

  v_expected_snapshot_version := format('revision:%s:%s', v_revision.id, v_revision.revision_version);
  IF p_review_snapshot_version IS DISTINCT FROM v_expected_snapshot_version THEN
    RAISE EXCEPTION 'company_profile_revision_stale_review';
  END IF;

  SELECT *
  INTO v_company
  FROM companies
  WHERE id = v_revision.company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'company_profile_revision_company_not_found';
  END IF;

  IF v_company.profile_base_hash IS DISTINCT FROM v_revision.profile_base_hash THEN
    RAISE EXCEPTION 'company_profile_revision_company_drift';
  END IF;

  v_payload := v_revision.proposed_profile_json;

  UPDATE companies
  SET
    name = coalesce(v_payload->>'name', companies.name),
    address = coalesce(v_payload->>'address', companies.address),
    postal_code = v_payload->>'postalCode',
    prefecture = v_payload->>'prefecture',
    city = v_payload->>'city',
    street_address = v_payload->>'streetAddress',
    building = v_payload->>'building',
    contact_info = coalesce(v_payload->>'contactInfo', companies.contact_info),
    contact_phone = v_payload->>'contactPhone',
    contact_email = v_payload->>'contactEmail',
    contact_person = v_payload->>'contactPerson',
    contact_notes = v_payload->>'contactNotes',
    construction_license_number = v_payload->>'constructionLicenseNumber',
    invoice_registration_number = v_payload->>'invoiceRegistrationNumber',
    website_url = v_payload->>'websiteUrl',
    instagram_url = v_payload->>'instagramUrl',
    x_url = v_payload->>'xUrl',
    facebook_url = v_payload->>'facebookUrl',
    capital_amount = CASE
      WHEN v_payload ? 'capitalAmount' AND jsonb_typeof(v_payload->'capitalAmount') = 'number'
        THEN (v_payload->>'capitalAmount')::bigint
      ELSE NULL
    END,
    founded_year = CASE
      WHEN v_payload ? 'foundedYear' AND jsonb_typeof(v_payload->'foundedYear') = 'number'
        THEN (v_payload->>'foundedYear')::integer
      ELSE NULL
    END,
    employee_count = CASE
      WHEN v_payload ? 'employeeCount' AND jsonb_typeof(v_payload->'employeeCount') = 'number'
        THEN (v_payload->>'employeeCount')::integer
      ELSE NULL
    END,
    service_area_prefectures = ARRAY(
      SELECT jsonb_array_elements_text(coalesce(v_payload->'serviceAreaPrefectures', '[]'::jsonb))
    ),
    business_category_large_codes = ARRAY(
      SELECT jsonb_array_elements_text(coalesce(v_payload->'businessCategoryLargeCodes', '[]'::jsonb))
    ),
    business_category_small_codes = ARRAY(
      SELECT jsonb_array_elements_text(coalesce(v_payload->'businessCategorySmallCodes', '[]'::jsonb))
    ),
    specialties = v_payload->>'specialties',
    strengths = v_payload->>'strengths',
    updated_at = timezone('utc', now())
  WHERE id = v_revision.company_id
  RETURNING * INTO v_company;

  UPDATE company_profile_revisions
  SET
    status = 'approved',
    reviewed_by_admin_id = p_admin_user_id,
    reviewed_at = timezone('utc', now()),
    rejection_reason = NULL,
    overlay_dismissed_at = timezone('utc', now()),
    updated_at = timezone('utc', now())
  WHERE id = p_revision_id
  RETURNING * INTO v_revision;

  RETURN QUERY
  SELECT
    v_revision.id,
    v_company.id,
    v_company.name,
    v_company.status,
    v_revision.status,
    v_company.profile_base_hash;
END;
$$;
