-- RPC function: Atomic application approval (matching establishment)
-- Performs: application status update + chat room creation + notifications creation
CREATE OR REPLACE FUNCTION public.approve_application(
  p_application_id TEXT,
  p_approver_company_id TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_application RECORD;
  v_project RECORD;
  v_chat_room_id TEXT;
  v_posting_users TEXT[];
  v_applicant_users TEXT[];
  v_all_participants TEXT[];
BEGIN
  -- 1. Fetch and lock application (optimistic locking: must be pending)
  SELECT * INTO v_application
  FROM applications
  WHERE id = p_application_id AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found or not pending';
  END IF;

  -- 2. Fetch project and verify ownership
  SELECT * INTO v_project
  FROM projects
  WHERE id = v_application.project_id;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'Project not found (may have been deleted)';
  END IF;

  IF v_project.company_id != p_approver_company_id THEN
    RAISE EXCEPTION 'Not authorized to approve this application';
  END IF;

  -- 3. Update application status
  UPDATE applications
  SET status = 'approved', updated_at = NOW()
  WHERE id = p_application_id;

  -- 4. Get all user IDs for both companies
  SELECT ARRAY_AGG(id) INTO v_posting_users
  FROM users WHERE company_id = v_project.company_id;

  SELECT ARRAY_AGG(id) INTO v_applicant_users
  FROM users WHERE company_id = v_application.applicant_company_id;

  v_all_participants := COALESCE(v_posting_users, '{}') || COALESCE(v_applicant_users, '{}');

  -- 5. Create chat room (with duplicate check)
  SELECT id INTO v_chat_room_id
  FROM chat_rooms
  WHERE project_id = v_application.project_id
    AND company_ids @> ARRAY[v_project.company_id, v_application.applicant_company_id]
    AND company_ids <@ ARRAY[v_project.company_id, v_application.applicant_company_id];

  IF v_chat_room_id IS NULL THEN
    INSERT INTO chat_rooms (project_id, company_ids, participant_user_ids)
    VALUES (
      v_application.project_id,
      ARRAY[v_project.company_id, v_application.applicant_company_id],
      v_all_participants
    )
    RETURNING id INTO v_chat_room_id;
  ELSE
    -- Add any new participants to existing chat room
    UPDATE chat_rooms
    SET participant_user_ids = (
      SELECT ARRAY_AGG(DISTINCT uid)
      FROM unnest(COALESCE(participant_user_ids, '{}') || v_all_participants) AS uid
    )
    WHERE id = v_chat_room_id;
  END IF;

  -- 6. Create notifications for posting company users
  IF v_posting_users IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, body, reference_id)
    SELECT
      uid,
      'match_established',
      'マッチングが成立しました',
      '案件「' || v_project.title || '」でマッチングが成立しました',
      p_application_id
    FROM unnest(v_posting_users) AS uid;
  END IF;

  -- 7. Create notifications for applicant company users
  IF v_applicant_users IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, body, reference_id)
    SELECT
      uid,
      'match_established',
      'マッチングが成立しました',
      '案件「' || v_project.title || '」でマッチングが成立しました',
      p_application_id
    FROM unnest(v_applicant_users) AS uid;
  END IF;

  -- 8. Return result
  RETURN json_build_object(
    'application_id', p_application_id,
    'chat_room_id', v_chat_room_id,
    'posting_company_id', v_project.company_id,
    'applicant_company_id', v_application.applicant_company_id
  );
END;
$$;

-- Restrict execution to service_role only
REVOKE EXECUTE ON FUNCTION public.approve_application(TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.approve_application(TEXT, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.approve_application(TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.approve_application(TEXT, TEXT) TO service_role;
