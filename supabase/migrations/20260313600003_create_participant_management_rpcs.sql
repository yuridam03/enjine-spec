-- Migration: Create participant management RPCs (transactional)
-- Ensures chat_rooms.participant_user_ids and chat_room_participants stay in sync

-- Add participant (transactional)
CREATE OR REPLACE FUNCTION public.add_chat_room_participant(
  p_chat_room_id TEXT,
  p_user_id TEXT
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_participants TEXT[];
BEGIN
  -- Append to participant_user_ids array
  UPDATE chat_rooms
  SET participant_user_ids = array_append(participant_user_ids, p_user_id)
  WHERE id = p_chat_room_id
    AND NOT (p_user_id = ANY(participant_user_ids))
  RETURNING participant_user_ids INTO v_new_participants;

  IF v_new_participants IS NULL THEN
    -- User already a participant, just return current list
    SELECT participant_user_ids INTO v_new_participants
    FROM chat_rooms WHERE id = p_chat_room_id;
    RETURN v_new_participants;
  END IF;

  -- Insert into chat_room_participants
  INSERT INTO chat_room_participants (chat_room_id, user_id)
  VALUES (p_chat_room_id, p_user_id)
  ON CONFLICT (chat_room_id, user_id) DO NOTHING;

  RETURN v_new_participants;
END;
$$;

-- Remove participant (transactional)
CREATE OR REPLACE FUNCTION public.remove_chat_room_participant(
  p_chat_room_id TEXT,
  p_user_id TEXT
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_participants TEXT[];
BEGIN
  -- Remove from participant_user_ids array
  UPDATE chat_rooms
  SET participant_user_ids = array_remove(participant_user_ids, p_user_id)
  WHERE id = p_chat_room_id
  RETURNING participant_user_ids INTO v_new_participants;

  -- Delete from chat_room_participants
  DELETE FROM chat_room_participants
  WHERE chat_room_id = p_chat_room_id AND user_id = p_user_id;

  RETURN v_new_participants;
END;
$$;

-- Restrict to service_role
REVOKE EXECUTE ON FUNCTION public.add_chat_room_participant(TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.add_chat_room_participant(TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.add_chat_room_participant(TEXT, TEXT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.remove_chat_room_participant(TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.remove_chat_room_participant(TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.remove_chat_room_participant(TEXT, TEXT) TO service_role;
