-- Migration: Create mark_messages_as_read RPC function
-- Depends on: migration 8 (messages)
-- Atomically marks messages as read by appending user_id to read_by_user_ids

CREATE OR REPLACE FUNCTION public.mark_messages_as_read(
  p_chat_room_id TEXT,
  p_user_id TEXT,
  p_before_timestamp TIMESTAMPTZ
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated_count INTEGER;
BEGIN
  UPDATE messages
  SET read_by_user_ids = array_append(read_by_user_ids, p_user_id)
  WHERE chat_room_id = p_chat_room_id
    AND created_at <= p_before_timestamp
    AND NOT (p_user_id = ANY(read_by_user_ids));

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  RETURN v_updated_count;
END;
$$;

-- Restrict execution to service_role only
REVOKE EXECUTE ON FUNCTION public.mark_messages_as_read(TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.mark_messages_as_read(TEXT, TEXT, TIMESTAMPTZ) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.mark_messages_as_read(TEXT, TEXT, TIMESTAMPTZ) TO service_role;
