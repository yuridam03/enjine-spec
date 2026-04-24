-- Migration 40-3: Harden RLS update policies after final review
-- Fixes missing WITH CHECK clauses and blocks direct authenticated privilege escalation.

-- companies: keep access scoped to own company admin, but freeze system-managed fields
DROP POLICY IF EXISTS "companies_update" ON companies;
CREATE POLICY "companies_update" ON companies
  FOR UPDATE USING (
    id = public.requesting_user_company_id()
    AND EXISTS (
      SELECT 1 FROM users
      WHERE users.id = public.requesting_user_id()
      AND users.role = 'admin'
    )
  ) WITH CHECK (
    id = public.requesting_user_company_id()
    AND status IS NOT DISTINCT FROM (SELECT c.status FROM companies c WHERE c.id = id)
    AND identity_verification_status IS NOT DISTINCT FROM (
      SELECT c.identity_verification_status FROM companies c WHERE c.id = id
    )
    AND stripe_identity_session_id IS NOT DISTINCT FROM (
      SELECT c.stripe_identity_session_id FROM companies c WHERE c.id = id
    )
    AND anti_social_check_status IS NOT DISTINCT FROM (
      SELECT c.anti_social_check_status FROM companies c WHERE c.id = id
    )
    AND anti_social_check_expires_at IS NOT DISTINCT FROM (
      SELECT c.anti_social_check_expires_at FROM companies c WHERE c.id = id
    )
    AND referral_code IS NOT DISTINCT FROM (SELECT c.referral_code FROM companies c WHERE c.id = id)
    AND referral_count IS NOT DISTINCT FROM (SELECT c.referral_count FROM companies c WHERE c.id = id)
    AND referral_badge IS NOT DISTINCT FROM (SELECT c.referral_badge FROM companies c WHERE c.id = id)
    AND average_rating IS NOT DISTINCT FROM (SELECT c.average_rating FROM companies c WHERE c.id = id)
    AND rejection_reason IS NOT DISTINCT FROM (SELECT c.rejection_reason FROM companies c WHERE c.id = id)
  );

-- construction_records: selected row must remain owned by the requesting user
DROP POLICY IF EXISTS "construction_records_update" ON construction_records;
CREATE POLICY "construction_records_update" ON construction_records
  FOR UPDATE USING (
    user_id = public.requesting_user_id()
  ) WITH CHECK (
    user_id = public.requesting_user_id()
  );

-- user_availability: prevent reassigning rows to other users
DROP POLICY IF EXISTS "user_availability_update" ON user_availability;
CREATE POLICY "user_availability_update" ON user_availability
  FOR UPDATE USING (
    user_id = public.requesting_user_id()
  ) WITH CHECK (
    user_id = public.requesting_user_id()
  );

-- applications: approver can update status only; ownership fields must stay unchanged
DROP POLICY IF EXISTS "applications_update" ON applications;
CREATE POLICY "applications_update" ON applications
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = applications.project_id
      AND projects.company_id = public.requesting_user_company_id()
    )
  ) WITH CHECK (
    applicant_company_id IS NOT DISTINCT FROM (
      SELECT a.applicant_company_id FROM applications a WHERE a.id = id
    )
    AND project_id IS NOT DISTINCT FROM (
      SELECT a.project_id FROM applications a WHERE a.id = id
    )
    AND assigned_user_ids IS NOT DISTINCT FROM (
      SELECT a.assigned_user_ids FROM applications a WHERE a.id = id
    )
  );

-- notifications: selected row must remain attached to the requesting user
DROP POLICY IF EXISTS "notifications_update" ON notifications;
CREATE POLICY "notifications_update" ON notifications
  FOR UPDATE USING (
    user_id = public.requesting_user_id()
  ) WITH CHECK (
    user_id = public.requesting_user_id()
  );

-- reviews: direct authenticated inserts cannot create self-reviews
DROP POLICY IF EXISTS "reviews_insert" ON reviews;
CREATE POLICY "reviews_insert" ON reviews
  FOR INSERT WITH CHECK (
    reviewer_company_id = public.requesting_user_company_id()
    AND reviewer_company_id IS DISTINCT FROM target_company_id
  );
