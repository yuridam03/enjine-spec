-- 求人画像 URL を配列に追加（上限チェック + 重複排除付き）
CREATE OR REPLACE FUNCTION public.append_job_posting_image(
  p_id TEXT,
  p_url TEXT,
  p_max_images INT DEFAULT 6
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_image_urls TEXT[];
  v_current_count INT;
BEGIN
  -- 行ロックを取得して競合を防止
  SELECT image_urls INTO v_image_urls
  FROM job_postings
  WHERE id = p_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Job posting not found: %', p_id;
  END IF;

  v_current_count := coalesce(array_length(v_image_urls, 1), 0);

  -- 上限チェック（DB レベルで競合時の超過を防止）
  IF v_current_count >= p_max_images THEN
    RAISE EXCEPTION 'Maximum % images allowed', p_max_images;
  END IF;

  -- 重複 URL チェック
  IF p_url = ANY(v_image_urls) THEN
    RAISE EXCEPTION 'Image URL already exists';
  END IF;

  UPDATE job_postings
  SET image_urls = array_append(image_urls, p_url),
      updated_at = NOW()
  WHERE id = p_id
  RETURNING image_urls INTO v_image_urls;

  RETURN v_image_urls;
END;
$$;

-- 求人画像 URL を配列から削除
CREATE OR REPLACE FUNCTION public.remove_job_posting_image(
  p_id TEXT,
  p_url TEXT
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_image_urls TEXT[];
BEGIN
  UPDATE job_postings
  SET image_urls = array_remove(image_urls, p_url),
      updated_at = NOW()
  WHERE id = p_id
  RETURNING image_urls INTO v_image_urls;

  RETURN v_image_urls;
END;
$$;

-- 実行権限制限
REVOKE EXECUTE ON FUNCTION public.append_job_posting_image FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.append_job_posting_image FROM anon;
REVOKE EXECUTE ON FUNCTION public.append_job_posting_image FROM authenticated;
GRANT EXECUTE ON FUNCTION public.append_job_posting_image TO service_role;

REVOKE EXECUTE ON FUNCTION public.remove_job_posting_image FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.remove_job_posting_image FROM anon;
REVOKE EXECUTE ON FUNCTION public.remove_job_posting_image FROM authenticated;
GRANT EXECUTE ON FUNCTION public.remove_job_posting_image TO service_role;
