ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS merged_into_company_id text REFERENCES companies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS merged_at timestamptz,
  ADD COLUMN IF NOT EXISTS merged_by_user_id text REFERENCES admin_users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS merge_note text;

CREATE INDEX IF NOT EXISTS companies_merged_into_company_id_idx
  ON companies(merged_into_company_id);

CREATE TABLE IF NOT EXISTS company_merge_audits (
  id text PRIMARY KEY DEFAULT ('cma_' || replace(gen_random_uuid()::text, '-', '')),
  source_company_id text NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  target_company_id text NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  actor_admin_id text NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS company_merge_audits_source_company_id_idx
  ON company_merge_audits(source_company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS company_merge_audits_target_company_id_idx
  ON company_merge_audits(target_company_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.merge_companies(
  p_source_company_id text,
  p_target_company_id text,
  p_actor_admin_id text,
  p_reason text
) RETURNS TABLE (
  audit_id text,
  source_company_id text,
  target_company_id text,
  target_company_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source companies%ROWTYPE;
  v_target companies%ROWTYPE;
  v_audit_id text;
BEGIN
  IF p_source_company_id IS NULL OR p_target_company_id IS NULL THEN
    RAISE EXCEPTION 'company_merge_invalid_pair';
  END IF;

  IF p_source_company_id = p_target_company_id THEN
    RAISE EXCEPTION 'company_merge_same_company';
  END IF;

  IF coalesce(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'company_merge_reason_required';
  END IF;

  PERFORM 1
  FROM admin_users
  WHERE id = p_actor_admin_id
    AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'company_merge_admin_not_found';
  END IF;

  SELECT *
  INTO v_source
  FROM companies
  WHERE id = p_source_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'company_merge_source_not_found';
  END IF;

  SELECT *
  INTO v_target
  FROM companies
  WHERE id = p_target_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'company_merge_target_not_found';
  END IF;

  IF v_source.merged_into_company_id IS NOT NULL THEN
    RAISE EXCEPTION 'company_merge_source_already_merged';
  END IF;

  IF v_target.merged_into_company_id IS NOT NULL THEN
    RAISE EXCEPTION 'company_merge_target_already_merged';
  END IF;

  IF v_target.status <> 'active' THEN
    RAISE EXCEPTION 'company_merge_target_not_active';
  END IF;

  PERFORM 1
  FROM company_profile_revisions
  WHERE company_id = p_source_company_id
    AND status = 'pending_review';

  IF FOUND THEN
    RAISE EXCEPTION 'company_merge_pending_revision';
  END IF;

  INSERT INTO company_merge_audits (
    source_company_id,
    target_company_id,
    actor_admin_id,
    reason
  )
  VALUES (
    p_source_company_id,
    p_target_company_id,
    p_actor_admin_id,
    p_reason
  )
  RETURNING id INTO v_audit_id;

  UPDATE users
  SET company_id = p_target_company_id
  WHERE company_id = p_source_company_id;

  UPDATE projects
  SET company_id = p_target_company_id
  WHERE company_id = p_source_company_id;

  UPDATE job_postings
  SET company_id = p_target_company_id
  WHERE company_id = p_source_company_id;

  UPDATE applications
  SET applicant_company_id = p_target_company_id
  WHERE applicant_company_id = p_source_company_id;

  UPDATE purchase_orders
  SET
    ordering_company_id = CASE
      WHEN ordering_company_id = p_source_company_id THEN p_target_company_id
      ELSE ordering_company_id
    END,
    receiving_company_id = CASE
      WHEN receiving_company_id = p_source_company_id THEN p_target_company_id
      ELSE receiving_company_id
    END
  WHERE ordering_company_id = p_source_company_id
     OR receiving_company_id = p_source_company_id;

  UPDATE invoices
  SET
    company_id = CASE
      WHEN company_id = p_source_company_id THEN p_target_company_id
      ELSE company_id
    END,
    client_company_id = CASE
      WHEN client_company_id = p_source_company_id THEN p_target_company_id
      ELSE client_company_id
    END
  WHERE company_id = p_source_company_id
     OR client_company_id = p_source_company_id;

  DELETE FROM referrals source_ref
  USING referrals target_ref
  WHERE source_ref.referred_company_id = p_source_company_id
    AND target_ref.referred_company_id = p_target_company_id;

  UPDATE referrals
  SET referrer_company_id = p_target_company_id
  WHERE referrer_company_id = p_source_company_id;

  UPDATE referrals
  SET referred_company_id = p_target_company_id
  WHERE referred_company_id = p_source_company_id;

  UPDATE reviews
  SET
    reviewer_company_id = CASE
      WHEN reviewer_company_id = p_source_company_id THEN p_target_company_id
      ELSE reviewer_company_id
    END,
    target_company_id = CASE
      WHEN target_company_id = p_source_company_id THEN p_target_company_id
      ELSE target_company_id
    END
  WHERE reviewer_company_id = p_source_company_id
     OR target_company_id = p_source_company_id;

  UPDATE anti_social_checks
  SET company_id = p_target_company_id
  WHERE company_id = p_source_company_id;

  DELETE FROM company_badges source_badges
  USING company_badges target_badges
  WHERE source_badges.company_id = p_source_company_id
    AND target_badges.company_id = p_target_company_id
    AND source_badges.badge_type = target_badges.badge_type;

  UPDATE company_badges
  SET company_id = p_target_company_id
  WHERE company_id = p_source_company_id;

  DELETE FROM badge_applications source_apps
  USING badge_applications target_apps
  WHERE source_apps.company_id = p_source_company_id
    AND target_apps.company_id = p_target_company_id
    AND source_apps.badge_type = target_apps.badge_type
    AND source_apps.status IN ('submitted', 'under_review')
    AND target_apps.status IN ('submitted', 'under_review');

  UPDATE badge_applications
  SET company_id = p_target_company_id
  WHERE company_id = p_source_company_id;

  UPDATE company_profile_revisions
  SET company_id = p_target_company_id
  WHERE company_id = p_source_company_id;

  UPDATE chat_rooms
  SET company_ids = (
    SELECT array_agg(DISTINCT company_id ORDER BY company_id)
    FROM unnest(
      array_replace(chat_rooms.company_ids, p_source_company_id, p_target_company_id)
    ) AS company_id
  )
  WHERE company_ids @> ARRAY[p_source_company_id];

  UPDATE companies
  SET
    status = 'suspended',
    merged_into_company_id = p_target_company_id,
    merged_at = timezone('utc', now()),
    merged_by_user_id = p_actor_admin_id,
    merge_note = p_reason,
    updated_at = timezone('utc', now())
  WHERE id = p_source_company_id;

  RETURN QUERY
  SELECT
    v_audit_id,
    p_source_company_id,
    p_target_company_id,
    v_target.name;
END;
$$;
