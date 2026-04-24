-- UPSERT function for LINE login callback.
-- New users: insert with phone_verified=false, role='member'.
-- Existing users: only update display_name and avatar_url (preserves role/phone_verified).
CREATE OR REPLACE FUNCTION public.upsert_line_user(
  p_line_user_id TEXT,
  p_display_name TEXT,
  p_avatar_url TEXT DEFAULT NULL
)
RETURNS SETOF users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  INSERT INTO users (line_user_id, display_name, avatar_url, phone_verified, role)
  VALUES (p_line_user_id, p_display_name, p_avatar_url, false, 'member')
  ON CONFLICT (line_user_id) DO UPDATE
    SET display_name = EXCLUDED.display_name,
        avatar_url = EXCLUDED.avatar_url,
        updated_at = NOW()
  RETURNING *;
END;
$$;
