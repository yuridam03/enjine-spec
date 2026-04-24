-- RPC functions for member management:
-- 1. change_member_role - Change a member's role (admin/member)
-- 2. remove_company_member - Remove a member from the company

-- ============================================================
-- 1. change_member_role
-- ============================================================
CREATE OR REPLACE FUNCTION public.change_member_role(
  p_company_id TEXT,
  p_target_user_id TEXT,
  p_requesting_user_id TEXT,
  p_new_role TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_company_id TEXT;
  v_target_current_role TEXT;
  v_admin_count INT;
BEGIN
  -- Cannot change own role
  IF p_target_user_id = p_requesting_user_id THEN
    RAISE EXCEPTION 'CANNOT_CHANGE_OWN_ROLE';
  END IF;

  -- Validate role value
  IF p_new_role NOT IN ('admin', 'member') THEN
    RAISE EXCEPTION 'INVALID_ROLE';
  END IF;

  -- Verify requesting user is admin of the same company (defense layer)
  PERFORM 1 FROM users
  WHERE id = p_requesting_user_id
    AND company_id = p_company_id
    AND role = 'admin';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REQUESTING_USER_NOT_ADMIN';
  END IF;

  -- Verify target user belongs to same company (with row lock)
  SELECT company_id, role INTO v_target_company_id, v_target_current_role
  FROM users WHERE id = p_target_user_id FOR UPDATE;

  IF v_target_company_id IS NULL OR v_target_company_id != p_company_id THEN
    RAISE EXCEPTION 'MEMBER_NOT_FOUND';
  END IF;

  -- No-op if already same role
  IF v_target_current_role = p_new_role THEN
    RETURN;
  END IF;

  -- When demoting admin -> member: ensure at least 1 admin remains
  IF v_target_current_role = 'admin' AND p_new_role = 'member' THEN
    SELECT COUNT(*) INTO v_admin_count
    FROM users
    WHERE company_id = p_company_id AND role = 'admin'
    FOR UPDATE;

    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'LAST_ADMIN_CANNOT_DEMOTE';
    END IF;
  END IF;

  -- Update role
  UPDATE users
  SET role = p_new_role,
      updated_at = NOW()
  WHERE id = p_target_user_id
    AND company_id = p_company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FAILED_TO_UPDATE_ROLE';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.change_member_role FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.change_member_role FROM anon;
REVOKE EXECUTE ON FUNCTION public.change_member_role FROM authenticated;
GRANT EXECUTE ON FUNCTION public.change_member_role TO service_role;

-- ============================================================
-- 2. remove_company_member
-- ============================================================
CREATE OR REPLACE FUNCTION public.remove_company_member(
  p_company_id TEXT,
  p_target_user_id TEXT,
  p_requesting_user_id TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_company_id TEXT;
  v_target_role TEXT;
  v_admin_count INT;
BEGIN
  -- Cannot remove self
  IF p_target_user_id = p_requesting_user_id THEN
    RAISE EXCEPTION 'CANNOT_REMOVE_SELF';
  END IF;

  -- Verify requesting user is admin of the same company (defense layer)
  PERFORM 1 FROM users
  WHERE id = p_requesting_user_id
    AND company_id = p_company_id
    AND role = 'admin';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REQUESTING_USER_NOT_ADMIN';
  END IF;

  -- Verify target user belongs to same company (with row lock)
  SELECT company_id, role INTO v_target_company_id, v_target_role
  FROM users WHERE id = p_target_user_id FOR UPDATE;

  IF v_target_company_id IS NULL OR v_target_company_id != p_company_id THEN
    RAISE EXCEPTION 'MEMBER_NOT_FOUND';
  END IF;

  -- When removing an admin: ensure at least 1 admin remains
  IF v_target_role = 'admin' THEN
    SELECT COUNT(*) INTO v_admin_count
    FROM users
    WHERE company_id = p_company_id AND role = 'admin'
    FOR UPDATE;

    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'LAST_ADMIN_CANNOT_REMOVE';
    END IF;
  END IF;

  -- Remove user from company (set company_id NULL, role back to member)
  UPDATE users
  SET company_id = NULL,
      role = 'member',
      updated_at = NOW()
  WHERE id = p_target_user_id
    AND company_id = p_company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FAILED_TO_REMOVE';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.remove_company_member FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.remove_company_member FROM anon;
REVOKE EXECUTE ON FUNCTION public.remove_company_member FROM authenticated;
GRANT EXECUTE ON FUNCTION public.remove_company_member TO service_role;
