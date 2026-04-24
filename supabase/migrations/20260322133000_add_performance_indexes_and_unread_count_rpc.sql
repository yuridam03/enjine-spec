-- Task 42: performance indexes + unread-count RPC

CREATE INDEX IF NOT EXISTS idx_reviews_target_company_id
ON reviews(target_company_id);

CREATE INDEX IF NOT EXISTS idx_reviews_project_id
ON reviews(project_id);

CREATE INDEX IF NOT EXISTS idx_applications_applicant_company_id
ON applications(applicant_company_id);

CREATE INDEX IF NOT EXISTS idx_job_postings_company_id
ON job_postings(company_id);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer_company_id
ON referrals(referrer_company_id);

CREATE OR REPLACE FUNCTION public.count_unread_messages(
  p_user_id TEXT,
  p_room_ids TEXT[],
  p_joined_ats TIMESTAMPTZ[]
)
RETURNS BIGINT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  total BIGINT := 0;
  i INT;
  room_count INT;
  joined_count INT;
BEGIN
  room_count := COALESCE(array_length(p_room_ids, 1), 0);
  joined_count := COALESCE(array_length(p_joined_ats, 1), 0);

  IF room_count = 0 OR joined_count = 0 THEN
    RETURN 0;
  END IF;

  IF room_count <> joined_count THEN
    RAISE EXCEPTION 'count_unread_messages arg length mismatch: room_ids=% joined_ats=%', room_count, joined_count;
  END IF;

  FOR i IN 1..room_count LOOP
    total := total + (
      SELECT COUNT(*)
      FROM messages m
      WHERE m.chat_room_id = p_room_ids[i]
        AND m.created_at >= p_joined_ats[i]
        AND (
          m.read_by_user_ids IS NULL
          OR NOT (m.read_by_user_ids @> ARRAY[p_user_id]::TEXT[])
        )
    );
  END LOOP;

  RETURN total;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.count_unread_messages(TEXT, TEXT[], TIMESTAMPTZ[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.count_unread_messages(TEXT, TEXT[], TIMESTAMPTZ[]) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.count_unread_messages(TEXT, TEXT[], TIMESTAMPTZ[]) TO service_role;
