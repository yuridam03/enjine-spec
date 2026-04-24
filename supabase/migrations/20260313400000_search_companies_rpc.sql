-- Migration: search_companies_and_users RPC function + performance indexes
-- Task 18: 企業・ユーザー検索機能

-- 1. RPC function for company-user search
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

  -- 単一の WITH 文で total と companies を同時に算出（CTE スコープ問題回避）
  WITH matching_companies AS (
    SELECT c.*
    FROM companies c
    WHERE c.status = 'active'
      -- 少なくとも1人の verified ユーザーが存在すること
      AND EXISTS (
        SELECT 1 FROM users u WHERE u.company_id = c.id AND u.phone_verified = true
      )
      -- 企業レベルフィルタ
      AND (p_receiving_interest IS NULL OR c.receiving_interest = p_receiving_interest)
      AND (p_location IS NULL OR c.address ILIKE '%' || p_location || '%')
      AND (NOT p_identity_verified OR c.identity_verification_status = 'verified')
      AND (NOT p_anti_social_checked OR c.anti_social_check_status = 'verified')
      AND (NOT p_has_referral_badge OR c.referral_badge IS NOT NULL)
      -- ユーザーレベルフィルタ（ユーザーフィルタがある場合のみ適用）
      AND (
        NOT v_has_user_filters
        OR EXISTS (
          SELECT 1 FROM users u
          WHERE u.company_id = c.id
            AND u.phone_verified = true
            AND (p_job_category IS NULL OR u.job_category ILIKE '%' || p_job_category || '%')
            AND (p_qualifications IS NULL OR u.qualifications && p_qualifications)
            -- 施工実績フィルタ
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
            -- 対応可能日程フィルタ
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
             'referral_badge', mc.referral_badge,
             'average_rating', mc.average_rating,
             'created_at', mc.created_at,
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
                 -- ユーザーフィルタがある場合、条件に合致するユーザーのみ返却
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
           -- ソートキー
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

-- 2. 実行権限の制限（SECURITY DEFINER のため）
REVOKE EXECUTE ON FUNCTION public.search_companies_and_users FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.search_companies_and_users FROM anon;
REVOKE EXECUTE ON FUNCTION public.search_companies_and_users FROM authenticated;
GRANT EXECUTE ON FUNCTION public.search_companies_and_users TO service_role;

-- 3. パフォーマンス用インデックス
-- users.qualifications の配列 overlap 検索用 GIN インデックス
CREATE INDEX IF NOT EXISTS idx_users_qualifications_gin
  ON users USING GIN (qualifications);

-- user_availability の日程範囲検索用複合インデックス
CREATE INDEX IF NOT EXISTS idx_user_availability_user_date
  ON user_availability (user_id, available_date);
