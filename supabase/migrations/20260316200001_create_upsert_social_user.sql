CREATE OR REPLACE FUNCTION public.upsert_social_user(
  p_provider TEXT,           -- 'google' | 'apple'
  p_provider_user_id TEXT,   -- Google sub or Apple sub
  p_email TEXT DEFAULT NULL,
  p_display_name TEXT DEFAULT NULL,
  p_avatar_url TEXT DEFAULT NULL
)
RETURNS SETOF users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_column_name TEXT;
BEGIN
  -- プロバイダに応じたカラム名を決定
  IF p_provider = 'google' THEN
    v_column_name := 'google_id';
  ELSIF p_provider = 'apple' THEN
    v_column_name := 'apple_id';
  ELSE
    RAISE EXCEPTION 'Invalid provider: %', p_provider;
  END IF;

  -- 1. プロバイダIDで既存ユーザーを検索
  EXECUTE format(
    'SELECT * FROM users WHERE %I = $1', v_column_name
  ) INTO v_user USING p_provider_user_id;

  IF v_user.id IS NOT NULL THEN
    -- 既存ユーザー: display_name, avatar_url を更新
    UPDATE users SET
      display_name = COALESCE(p_display_name, users.display_name),
      avatar_url = COALESCE(p_avatar_url, users.avatar_url),
      updated_at = NOW()
    WHERE id = v_user.id;
    RETURN QUERY SELECT * FROM users WHERE id = v_user.id;
    RETURN;
  END IF;

  -- 2. メールで既存ユーザーを検索（アカウント紐付け）
  -- ※ email_verified の担保は呼び出し側（コールバックAPI）で行う。
  --   RPC には verified 済みの email のみを渡す（未検証なら p_email=NULL）
  -- ※ email 比較は lower() で正規化（大小文字の違いによる不一致を防止）
  IF p_email IS NOT NULL THEN
    SELECT * INTO v_user FROM users WHERE lower(users.email) = lower(p_email);
    IF v_user.id IS NOT NULL THEN
      -- 既存ユーザーにプロバイダIDを紐付け
      EXECUTE format(
        'UPDATE users SET %I = $1, updated_at = NOW() WHERE id = $2', v_column_name
      ) USING p_provider_user_id, v_user.id;
      RETURN QUERY SELECT * FROM users WHERE id = v_user.id;
      RETURN;
    END IF;
  END IF;

  -- 3. 新規ユーザー作成
  EXECUTE format(
    'INSERT INTO users (%I, email, display_name, avatar_url, phone_verified, role)
     VALUES ($1, $2, $3, $4, false, ''member'')
     RETURNING *', v_column_name
  ) INTO v_user USING p_provider_user_id, p_email,
    COALESCE(p_display_name, 'ユーザー'), p_avatar_url;

  RETURN QUERY SELECT * FROM users WHERE id = v_user.id;
END;
$$;

-- anon/authenticated ロールへの実行権限付与（SECURITY DEFINER なので内部は full access）
GRANT EXECUTE ON FUNCTION public.upsert_social_user TO anon, authenticated;
