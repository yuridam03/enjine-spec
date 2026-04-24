-- Migration 15: Enable RLS and create policies
-- カスタム認証（LINE Login + JWT）を使用。Supabase Auth は使わない。
-- JWT クレームからユーザー ID を抽出するヘルパー関数を定義。

-- =====================================================================
-- Helper Functions
-- =====================================================================

-- JWT からユーザー ID を抽出
CREATE OR REPLACE FUNCTION public.requesting_user_id()
RETURNS TEXT AS $$
  SELECT COALESCE(
    current_setting('request.jwt.claims', true)::json->>'user_id',
    current_setting('request.jwt.claim.user_id', true)
  );
$$ LANGUAGE sql STABLE;

-- ユーザーの所属企業 ID を取得
-- SECURITY DEFINER + SET row_security = off で RLS 再帰を回避
CREATE OR REPLACE FUNCTION public.requesting_user_company_id()
RETURNS TEXT AS $$
  SELECT company_id FROM users WHERE id = public.requesting_user_id();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public SET row_security = off;

-- =====================================================================
-- Enable RLS on all tables
-- =====================================================================

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE construction_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_verification_codes ENABLE ROW LEVEL SECURITY;

-- =====================================================================
-- companies policies
-- =====================================================================

-- SELECT: active な企業は全ユーザーが閲覧可能 / 自社は任意ステータスで閲覧可能
CREATE POLICY "companies_select" ON companies
  FOR SELECT USING (
    status = 'active'
    OR id = public.requesting_user_company_id()
  );

-- UPDATE: 自社の admin のみ（status/identity/anti_social は service_role 経由で管理）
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
  );

-- =====================================================================
-- users policies
-- =====================================================================

-- SELECT: 自分自身 / 同一企業メンバー
CREATE POLICY "users_select" ON users
  FOR SELECT USING (
    id = public.requesting_user_id()
    OR company_id = public.requesting_user_company_id()
  );

-- UPDATE: 自分自身のみ（company_id/role の変更は不可 — service_role 経由で管理）
CREATE POLICY "users_update" ON users
  FOR UPDATE USING (
    id = public.requesting_user_id()
  ) WITH CHECK (
    id = public.requesting_user_id()
    AND company_id IS NOT DISTINCT FROM (SELECT company_id FROM users WHERE id = public.requesting_user_id())
    AND role IS NOT DISTINCT FROM (SELECT role FROM users WHERE id = public.requesting_user_id())
  );

-- =====================================================================
-- construction_records policies
-- =====================================================================

-- SELECT: 自分のレコード / 同一企業メンバーの閲覧可
CREATE POLICY "construction_records_select" ON construction_records
  FOR SELECT USING (
    user_id = public.requesting_user_id()
    OR EXISTS (
      SELECT 1 FROM users
      WHERE users.id = construction_records.user_id
      AND users.company_id = public.requesting_user_company_id()
    )
  );

-- INSERT: 自分のレコードのみ
CREATE POLICY "construction_records_insert" ON construction_records
  FOR INSERT WITH CHECK (
    user_id = public.requesting_user_id()
  );

-- UPDATE: 自分のレコードのみ
CREATE POLICY "construction_records_update" ON construction_records
  FOR UPDATE USING (
    user_id = public.requesting_user_id()
  );

-- DELETE: 自分のレコードのみ
CREATE POLICY "construction_records_delete" ON construction_records
  FOR DELETE USING (
    user_id = public.requesting_user_id()
  );

-- =====================================================================
-- user_availability policies
-- =====================================================================

-- SELECT: 全ユーザー閲覧可（検索用）
CREATE POLICY "user_availability_select" ON user_availability
  FOR SELECT USING (true);

-- INSERT: 自分のレコードのみ
CREATE POLICY "user_availability_insert" ON user_availability
  FOR INSERT WITH CHECK (
    user_id = public.requesting_user_id()
  );

-- UPDATE: 自分のレコードのみ
CREATE POLICY "user_availability_update" ON user_availability
  FOR UPDATE USING (
    user_id = public.requesting_user_id()
  );

-- DELETE: 自分のレコードのみ
CREATE POLICY "user_availability_delete" ON user_availability
  FOR DELETE USING (
    user_id = public.requesting_user_id()
  );

-- =====================================================================
-- projects policies
-- =====================================================================

-- SELECT: published は全ユーザー / 自社案件は任意ステータス
CREATE POLICY "projects_select" ON projects
  FOR SELECT USING (
    status = 'published'
    OR company_id = public.requesting_user_company_id()
  );

-- INSERT: 自社メンバーのみ
CREATE POLICY "projects_insert" ON projects
  FOR INSERT WITH CHECK (
    company_id = public.requesting_user_company_id()
  );

-- UPDATE: 自社メンバーのみ（company_id 変更不可）
CREATE POLICY "projects_update" ON projects
  FOR UPDATE USING (
    company_id = public.requesting_user_company_id()
  ) WITH CHECK (
    company_id = public.requesting_user_company_id()
  );

-- =====================================================================
-- applications policies
-- =====================================================================

-- SELECT: 応募元企業 / 案件投稿企業
CREATE POLICY "applications_select" ON applications
  FOR SELECT USING (
    applicant_company_id = public.requesting_user_company_id()
    OR EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = applications.project_id
      AND projects.company_id = public.requesting_user_company_id()
    )
  );

-- INSERT: 自社としてのみ応募可
CREATE POLICY "applications_insert" ON applications
  FOR INSERT WITH CHECK (
    applicant_company_id = public.requesting_user_company_id()
  );

-- UPDATE: 案件投稿企業のみ（承認/見送り、applicant_company_id 変更不可）
CREATE POLICY "applications_update" ON applications
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = applications.project_id
      AND projects.company_id = public.requesting_user_company_id()
    )
  ) WITH CHECK (
    applicant_company_id = applicant_company_id
  );

-- =====================================================================
-- chat_rooms policies
-- =====================================================================

-- SELECT: participant_user_ids に含まれるユーザーのみ
CREATE POLICY "chat_rooms_select" ON chat_rooms
  FOR SELECT USING (
    public.requesting_user_id() = ANY(participant_user_ids)
  );

-- =====================================================================
-- messages policies
-- =====================================================================

-- SELECT: チャット参加者のみ
CREATE POLICY "messages_select" ON messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM chat_rooms
      WHERE chat_rooms.id = messages.chat_room_id
      AND public.requesting_user_id() = ANY(chat_rooms.participant_user_ids)
    )
  );

-- INSERT: 参加者かつ sender_user_id = 自分
CREATE POLICY "messages_insert" ON messages
  FOR INSERT WITH CHECK (
    sender_user_id = public.requesting_user_id()
    AND EXISTS (
      SELECT 1 FROM chat_rooms
      WHERE chat_rooms.id = messages.chat_room_id
      AND public.requesting_user_id() = ANY(chat_rooms.participant_user_ids)
    )
  );

-- =====================================================================
-- notifications policies
-- =====================================================================

-- SELECT: 自分の通知のみ
CREATE POLICY "notifications_select" ON notifications
  FOR SELECT USING (
    user_id = public.requesting_user_id()
  );

-- UPDATE: 自分の通知のみ
CREATE POLICY "notifications_update" ON notifications
  FOR UPDATE USING (
    user_id = public.requesting_user_id()
  );

-- =====================================================================
-- reviews policies
-- =====================================================================

-- SELECT: 全ユーザー閲覧可
CREATE POLICY "reviews_select" ON reviews
  FOR SELECT USING (true);

-- INSERT: 自社として投稿
CREATE POLICY "reviews_insert" ON reviews
  FOR INSERT WITH CHECK (
    reviewer_company_id = public.requesting_user_company_id()
  );

-- =====================================================================
-- job_postings policies
-- =====================================================================

-- SELECT: published は全ユーザー / 自社は任意ステータス
CREATE POLICY "job_postings_select" ON job_postings
  FOR SELECT USING (
    status = 'published'
    OR company_id = public.requesting_user_company_id()
  );

-- INSERT: 自社のみ
CREATE POLICY "job_postings_insert" ON job_postings
  FOR INSERT WITH CHECK (
    company_id = public.requesting_user_company_id()
  );

-- UPDATE: 自社のみ（company_id 変更不可）
CREATE POLICY "job_postings_update" ON job_postings
  FOR UPDATE USING (
    company_id = public.requesting_user_company_id()
  ) WITH CHECK (
    company_id = public.requesting_user_company_id()
  );

-- =====================================================================
-- referrals: RLS有効だがポリシーなし（service_role 経由のみ）
-- =====================================================================
-- No policies — anon/authenticated access is fully blocked.

-- =====================================================================
-- sms_verification_codes: RLS有効だがポリシーなし（service_role 経由のみ）
-- =====================================================================
-- No policies — anon/authenticated access is fully blocked.
