-- 写真 URL を配列に追加（上限チェック + 重複排除付き）
CREATE OR REPLACE FUNCTION public.append_company_photo(
  p_company_id TEXT,
  p_photo_url TEXT,
  p_max_photos INT DEFAULT 10
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo_urls TEXT[];
  v_current_count INT;
BEGIN
  -- 行ロックを取得して競合を防止
  SELECT photo_urls INTO v_photo_urls
  FROM companies
  WHERE id = p_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Company not found: %', p_company_id;
  END IF;

  v_current_count := coalesce(array_length(v_photo_urls, 1), 0);

  -- 上限チェック（DB レベルで競合時の超過を防止）
  IF v_current_count >= p_max_photos THEN
    RAISE EXCEPTION 'Maximum % photos allowed', p_max_photos;
  END IF;

  -- 重複 URL チェック
  IF p_photo_url = ANY(v_photo_urls) THEN
    RAISE EXCEPTION 'Photo URL already exists';
  END IF;

  UPDATE companies
  SET photo_urls = array_append(photo_urls, p_photo_url),
      updated_at = NOW()
  WHERE id = p_company_id
  RETURNING photo_urls INTO v_photo_urls;

  RETURN v_photo_urls;
END;
$$;

-- 写真 URL を配列から削除
CREATE OR REPLACE FUNCTION public.remove_company_photo(
  p_company_id TEXT,
  p_photo_url TEXT
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo_urls TEXT[];
BEGIN
  UPDATE companies
  SET photo_urls = array_remove(photo_urls, p_photo_url),
      updated_at = NOW()
  WHERE id = p_company_id
  RETURNING photo_urls INTO v_photo_urls;

  RETURN v_photo_urls;
END;
$$;

-- 実行権限制限
REVOKE EXECUTE ON FUNCTION public.append_company_photo FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.append_company_photo FROM anon;
REVOKE EXECUTE ON FUNCTION public.append_company_photo FROM authenticated;
GRANT EXECUTE ON FUNCTION public.append_company_photo TO service_role;

REVOKE EXECUTE ON FUNCTION public.remove_company_photo FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.remove_company_photo FROM anon;
REVOKE EXECUTE ON FUNCTION public.remove_company_photo FROM authenticated;
GRANT EXECUTE ON FUNCTION public.remove_company_photo TO service_role;
