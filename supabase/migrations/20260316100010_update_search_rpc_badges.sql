-- Migration: Add badge filter parameters to search_companies_and_users RPC
-- Task 47-5: Search filter integration for unified badge system
--
-- New parameters:
--   p_has_any_badge BOOLEAN DEFAULT FALSE  -- Filter: at least 1 verified badge (grace period included)
--   p_badge_types TEXT[] DEFAULT NULL      -- Filter: specific badge types (all must be verified)
--
-- New response field:
--   verified_badge_count INT -- Count of verified badges per company

CREATE OR REPLACE FUNCTION public.search_companies_and_users(
  p_job_category TEXT DEFAULT NULL,
  p_qualifications TEXT[] DEFAULT NULL,
  p_construction_content TEXT DEFAULT NULL,
  p_construction_count_min INT DEFAULT NULL,
  p_construction_experience_min INT DEFAULT NULL,
  p_receiving_interest TEXT DEFAULT NULL,
  p_location TEXT DEFAULT NULL,
  p_available_from DATE DEFAULT NULL,
  p_available_to DATE DEFAULT NULL,
  p_identity_verified BOOLEAN DEFAULT FALSE,
  p_anti_social_checked BOOLEAN DEFAULT FALSE,
  p_has_referral_badge BOOLEAN DEFAULT FALSE,
  p_has_any_badge BOOLEAN DEFAULT FALSE,
  p_badge_types TEXT[] DEFAULT NULL,
  p_sort TEXT DEFAULT 'receiving_interest',
  p_limit INT DEFAULT 20,
  p_offset INT DEFAULT 0
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSON;
  v_has_user_filters BOOLEAN;
BEGIN
  v_has_user_filters := (
    p_job_category IS NOT NULL
    OR p_qualifications IS NOT NULL
    OR p_construction_content IS NOT NULL
    OR p_construction_count_min IS NOT NULL
    OR p_construction_experience_min IS NOT NULL
    OR p_available_from IS NOT NULL
    OR p_available_to IS NOT NULL
  );

  WITH matching_companies AS (
    SELECT c.*
    FROM companies c
    WHERE c.status = 'active'
      AND EXISTS (
        SELECT 1 FROM users u WHERE u.company_id = c.id AND u.phone_verified = true
      )
      AND (p_receiving_interest IS NULL OR c.receiving_interest = p_receiving_interest)
      AND (p_location IS NULL OR c.address ILIKE '%' || p_location || '%')
      AND (NOT p_identity_verified OR c.identity_verification_status = 'verified')
      AND (NOT p_anti_social_checked OR (c.anti_social_check_status = 'verified' AND (c.anti_social_check_expires_at IS NULL OR c.anti_social_check_expires_at >= NOW())))
      AND (NOT p_has_referral_badge OR c.referral_badge IS NOT NULL)
      -- p_has_any_badge: at least 1 verified badge (identity, antisocial, or company_badges)
      -- Grace period: expired within last 30 days still counts
      AND (
        NOT p_has_any_badge OR (
          c.identity_verification_status = 'verified'
          OR (c.anti_social_check_status = 'verified'
              AND (c.anti_social_check_expires_at IS NULL
                   OR c.anti_social_check_expires_at > NOW() - INTERVAL '30 days'))
          OR EXISTS (
            SELECT 1 FROM company_badges cb
            WHERE cb.company_id = c.id
              AND cb.status IN ('verified', 'expired')
              AND (cb.expires_at IS NULL
                   OR cb.expires_at > NOW() - INTERVAL '30 days')
          )
        )
      )
      -- p_badge_types: all specified badge types must be verified
      -- Empty array or NULL = no filter
      AND (
        p_badge_types IS NULL OR array_length(p_badge_types, 1) IS NULL OR (
          -- identity check (legacy)
          (NOT 'identity' = ANY(p_badge_types) OR c.identity_verification_status = 'verified')
          -- antisocial check (legacy, with grace period)
          AND (NOT 'antisocial' = ANY(p_badge_types) OR (
            c.anti_social_check_status = 'verified'
            AND (c.anti_social_check_expires_at IS NULL
                 OR c.anti_social_check_expires_at > NOW() - INTERVAL '30 days')
          ))
          -- new badge types (company_badges, with grace period)
          AND NOT EXISTS (
            SELECT unnest(p_badge_types) AS bt
            WHERE bt NOT IN ('identity', 'antisocial')
            EXCEPT
            SELECT cb.badge_type FROM company_badges cb
            WHERE cb.company_id = c.id
              AND cb.status IN ('verified', 'expired')
              AND (cb.expires_at IS NULL
                   OR cb.expires_at > NOW() - INTERVAL '30 days')
          )
        )
      )
      AND (
        NOT v_has_user_filters
        OR EXISTS (
          SELECT 1 FROM users u
          WHERE u.company_id = c.id
            AND u.phone_verified = true
            AND (p_job_category IS NULL OR u.job_category ILIKE '%' || p_job_category || '%')
            AND (p_qualifications IS NULL OR u.qualifications && p_qualifications)
            AND (
              (p_construction_content IS NULL AND p_construction_count_min IS NULL AND p_construction_experience_min IS NULL)
              OR EXISTS (
                SELECT 1 FROM construction_records cr
                WHERE cr.user_id = u.id
                  AND (p_construction_content IS NULL OR cr.content ILIKE '%' || p_construction_content || '%')
                  AND (p_construction_count_min IS NULL OR cr.count >= p_construction_count_min)
                  AND (p_construction_experience_min IS NULL OR cr.years_of_experience >= p_construction_experience_min)
              )
            )
            AND (
              p_available_from IS NULL
              OR EXISTS (
                SELECT 1 FROM user_availability ua
                WHERE ua.user_id = u.id
                  AND ua.available_date >= p_available_from
                  AND (p_available_to IS NULL OR ua.available_date <= p_available_to)
              )
            )
        )
      )
  )
  SELECT json_build_object(
    'companies', COALESCE(
      (SELECT json_agg(row_data ORDER BY sort_key1, sort_key2)
       FROM (
         SELECT
           json_build_object(
             'id', mc.id,
             'name', mc.name,
             'address', mc.address,
             'strengths', mc.strengths,
             'specialties', mc.specialties,
             'logo_url', mc.logo_url,
             'photo_urls', mc.photo_urls,
             'receiving_interest', mc.receiving_interest,
             'receiving_interest_set_at', mc.receiving_interest_set_at,
             'identity_verification_status', mc.identity_verification_status,
             'anti_social_check_status', mc.anti_social_check_status,
             'anti_social_check_expires_at', mc.anti_social_check_expires_at,
             'referral_badge', mc.referral_badge,
             'average_rating', mc.average_rating,
             'created_at', mc.created_at,
             'verified_badge_count', (
               (CASE WHEN mc.identity_verification_status = 'verified' THEN 1 ELSE 0 END)
               + (CASE WHEN mc.anti_social_check_status = 'verified'
                       AND (mc.anti_social_check_expires_at IS NULL OR mc.anti_social_check_expires_at >= NOW())
                  THEN 1 ELSE 0 END)
               + (SELECT COUNT(*) FROM company_badges cb
                  WHERE cb.company_id = mc.id
                    AND cb.status = 'verified'
                    AND (cb.expires_at IS NULL OR cb.expires_at >= NOW()))
             ),
             'users', (
               SELECT COALESCE(json_agg(json_build_object(
                 'id', u.id,
                 'display_name', u.display_name,
                 'avatar_url', u.avatar_url,
                 'job_category', u.job_category,
                 'qualifications', u.qualifications
               ) ORDER BY u.created_at), '[]'::json)
               FROM users u
               WHERE u.company_id = mc.id AND u.phone_verified = true
                 AND (NOT v_has_user_filters OR (
                   (p_job_category IS NULL OR u.job_category ILIKE '%' || p_job_category || '%')
                   AND (p_qualifications IS NULL OR u.qualifications && p_qualifications)
                   AND (
                     (p_construction_content IS NULL AND p_construction_count_min IS NULL AND p_construction_experience_min IS NULL)
                     OR EXISTS (
                       SELECT 1 FROM construction_records cr
                       WHERE cr.user_id = u.id
                         AND (p_construction_content IS NULL OR cr.content ILIKE '%' || p_construction_content || '%')
                         AND (p_construction_count_min IS NULL OR cr.count >= p_construction_count_min)
                         AND (p_construction_experience_min IS NULL OR cr.years_of_experience >= p_construction_experience_min)
                     )
                   )
                   AND (
                     p_available_from IS NULL
                     OR EXISTS (
                       SELECT 1 FROM user_availability ua
                       WHERE ua.user_id = u.id
                         AND ua.available_date >= p_available_from
                         AND (p_available_to IS NULL OR ua.available_date <= p_available_to)
                     )
                   )
                 ))
             )
           ) AS row_data,
           CASE
             WHEN p_sort = 'rating' THEN (-COALESCE(mc.average_rating, 0))::FLOAT
             WHEN p_sort = 'newest' THEN (-EXTRACT(EPOCH FROM mc.created_at))::FLOAT
             ELSE (CASE mc.receiving_interest
               WHEN 'urgent' THEN 1 WHEN 'soon' THEN 2 ELSE 3 END)::FLOAT
           END AS sort_key1,
           CASE
             WHEN p_sort = 'rating' THEN
               (CASE mc.receiving_interest WHEN 'urgent' THEN 1 WHEN 'soon' THEN 2 ELSE 3 END)::FLOAT
             WHEN p_sort IS NULL OR p_sort = 'receiving_interest' THEN
               (-EXTRACT(EPOCH FROM mc.receiving_interest_set_at))::FLOAT
             ELSE 0::FLOAT
           END AS sort_key2
         FROM matching_companies mc
         ORDER BY sort_key1 ASC, sort_key2 ASC
         LIMIT p_limit
         OFFSET p_offset
       ) sub
      ), '[]'::json),
    'total', (SELECT COUNT(*) FROM matching_companies)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- Preserve permissions
REVOKE EXECUTE ON FUNCTION public.search_companies_and_users(
  TEXT,
  TEXT[],
  TEXT,
  INT,
  INT,
  TEXT,
  TEXT,
  DATE,
  DATE,
  BOOLEAN,
  BOOLEAN,
  BOOLEAN,
  BOOLEAN,
  TEXT[],
  TEXT,
  INT,
  INT
) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.search_companies_and_users(
  TEXT,
  TEXT[],
  TEXT,
  INT,
  INT,
  TEXT,
  TEXT,
  DATE,
  DATE,
  BOOLEAN,
  BOOLEAN,
  BOOLEAN,
  BOOLEAN,
  TEXT[],
  TEXT,
  INT,
  INT
) FROM anon;
REVOKE EXECUTE ON FUNCTION public.search_companies_and_users(
  TEXT,
  TEXT[],
  TEXT,
  INT,
  INT,
  TEXT,
  TEXT,
  DATE,
  DATE,
  BOOLEAN,
  BOOLEAN,
  BOOLEAN,
  BOOLEAN,
  TEXT[],
  TEXT,
  INT,
  INT
) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.search_companies_and_users(
  TEXT,
  TEXT[],
  TEXT,
  INT,
  INT,
  TEXT,
  TEXT,
  DATE,
  DATE,
  BOOLEAN,
  BOOLEAN,
  BOOLEAN,
  BOOLEAN,
  TEXT[],
  TEXT,
  INT,
  INT
) TO service_role;
