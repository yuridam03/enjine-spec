CREATE OR REPLACE FUNCTION public.upsert_auth_provider_user(
  p_provider TEXT,
  p_provider_user_id TEXT,
  p_email TEXT DEFAULT NULL,
  p_email_verified BOOLEAN DEFAULT FALSE,
  p_display_name TEXT DEFAULT NULL,
  p_avatar_url TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS SETOF users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_existing_provider user_auth_providers%ROWTYPE;
  v_verified_email TEXT;
  v_metadata JSONB := COALESCE(p_metadata, '{}'::jsonb);
BEGIN
  IF p_provider NOT IN ('line', 'google', 'apple') THEN
    RAISE EXCEPTION 'Invalid provider: %', p_provider;
  END IF;

  IF NULLIF(p_provider_user_id, '') IS NULL THEN
    RAISE EXCEPTION 'Provider user id is required';
  END IF;

  v_verified_email := CASE
    WHEN p_email IS NOT NULL AND p_email_verified THEN p_email
    ELSE NULL
  END;

  SELECT *
  INTO v_existing_provider
  FROM user_auth_providers
  WHERE provider = p_provider
    AND provider_user_id = p_provider_user_id;

  IF v_existing_provider.id IS NOT NULL THEN
    SELECT *
    INTO v_user
    FROM users
    WHERE id = v_existing_provider.user_id;
  END IF;

  IF v_user.id IS NULL AND p_provider = 'line' THEN
    SELECT *
    INTO v_user
    FROM users
    WHERE line_user_id = p_provider_user_id;
  END IF;

  IF v_user.id IS NULL AND v_verified_email IS NOT NULL THEN
    SELECT *
    INTO v_user
    FROM users
    WHERE lower(email) = lower(v_verified_email)
    ORDER BY created_at
    LIMIT 1;
  END IF;

  IF v_user.id IS NULL THEN
    INSERT INTO users (
      line_user_id,
      email,
      display_name,
      avatar_url,
      phone_verified,
      role
    )
    VALUES (
      CASE WHEN p_provider = 'line' THEN p_provider_user_id ELSE NULL END,
      v_verified_email,
      COALESCE(p_display_name, 'ユーザー'),
      p_avatar_url,
      FALSE,
      'member'
    )
    RETURNING *
    INTO v_user;
  ELSE
    UPDATE users
    SET line_user_id = CASE
          WHEN p_provider = 'line' THEN p_provider_user_id
          ELSE users.line_user_id
        END,
        email = CASE
          WHEN v_verified_email IS NOT NULL AND users.email IS NULL THEN v_verified_email
          ELSE users.email
        END,
        display_name = COALESCE(p_display_name, users.display_name),
        avatar_url = COALESCE(p_avatar_url, users.avatar_url),
        updated_at = NOW()
    WHERE id = v_user.id
    RETURNING *
    INTO v_user;
  END IF;

  INSERT INTO user_auth_providers (
    user_id,
    provider,
    provider_user_id,
    email,
    email_verified,
    display_name,
    avatar_url,
    metadata,
    last_used_at
  )
  VALUES (
    v_user.id,
    p_provider,
    p_provider_user_id,
    p_email,
    COALESCE(p_email_verified, FALSE),
    p_display_name,
    p_avatar_url,
    v_metadata,
    NOW()
  )
  ON CONFLICT (user_id, provider) DO UPDATE
  SET provider_user_id = EXCLUDED.provider_user_id,
      email = COALESCE(EXCLUDED.email, user_auth_providers.email),
      email_verified = CASE
        WHEN EXCLUDED.email IS NULL THEN user_auth_providers.email_verified
        ELSE EXCLUDED.email_verified
      END,
      display_name = COALESCE(EXCLUDED.display_name, user_auth_providers.display_name),
      avatar_url = COALESCE(EXCLUDED.avatar_url, user_auth_providers.avatar_url),
      metadata = CASE
        WHEN EXCLUDED.metadata = '{}'::jsonb THEN user_auth_providers.metadata
        ELSE user_auth_providers.metadata || EXCLUDED.metadata
      END,
      last_used_at = NOW(),
      updated_at = NOW();

  RETURN QUERY
  SELECT *
  FROM users
  WHERE id = v_user.id;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_auth_provider_user(TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, JSONB)
  FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.upsert_social_user(TEXT, TEXT, TEXT, TEXT, TEXT)
  FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.upsert_line_user(TEXT, TEXT, TEXT)
  FROM anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.upsert_auth_provider_user(TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, JSONB)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.upsert_social_user(TEXT, TEXT, TEXT, TEXT, TEXT)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.upsert_line_user(TEXT, TEXT, TEXT)
  TO service_role;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_has_auth_provider;
DROP INDEX IF EXISTS idx_users_google_id;
DROP INDEX IF EXISTS idx_users_apple_id;
ALTER TABLE users DROP COLUMN IF EXISTS google_id;
ALTER TABLE users DROP COLUMN IF EXISTS apple_id;
