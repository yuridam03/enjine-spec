-- Migration 16: Create storage buckets and policies
-- Depends on: migration 15 (RLS helper functions)
--
-- Buckets:
--   companies    — public, 8MB, image/jpeg + image/png
--   job-postings — public, 8MB, image/jpeg + image/png
--   messages     — private, 8MB, image/jpeg + image/png + application/pdf

-- =====================================================================
-- 1. Create Buckets
-- =====================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('companies', 'companies', true, 8388608, ARRAY['image/jpeg', 'image/png']),
  ('job-postings', 'job-postings', true, 8388608, ARRAY['image/jpeg', 'image/png']),
  ('messages', 'messages', false, 8388608, ARRAY['image/jpeg', 'image/png', 'application/pdf']);

-- =====================================================================
-- 2. Storage RLS Policies
-- =====================================================================

-- ----- companies bucket -----
-- SELECT: public bucket — 全ユーザー閲覧可
CREATE POLICY "companies_storage_select" ON storage.objects
  FOR SELECT USING (bucket_id = 'companies');

-- INSERT: 自社フォルダのみ書き込み可
CREATE POLICY "companies_storage_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'companies'
    AND (storage.foldername(name))[1] = public.requesting_user_company_id()
  );

-- UPDATE: 自社フォルダのみ（WITH CHECK で更新後も自社フォルダに制限）
CREATE POLICY "companies_storage_update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'companies'
    AND (storage.foldername(name))[1] = public.requesting_user_company_id()
  ) WITH CHECK (
    bucket_id = 'companies'
    AND (storage.foldername(name))[1] = public.requesting_user_company_id()
  );

-- DELETE: 自社フォルダのみ
CREATE POLICY "companies_storage_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'companies'
    AND (storage.foldername(name))[1] = public.requesting_user_company_id()
  );

-- ----- job-postings bucket -----
-- SELECT: public bucket — 全ユーザー閲覧可
CREATE POLICY "job_postings_storage_select" ON storage.objects
  FOR SELECT USING (bucket_id = 'job-postings');

-- INSERT: 自社求人フォルダのみ書き込み可
-- パス: {jobPostingId}/images/{imageId}.{ext}
-- job_postings テーブルで自社の求人か確認
CREATE POLICY "job_postings_storage_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'job-postings'
    AND EXISTS (
      SELECT 1 FROM job_postings
      WHERE job_postings.id = (storage.foldername(name))[1]
      AND job_postings.company_id = public.requesting_user_company_id()
    )
  );

-- UPDATE: 自社求人フォルダのみ（WITH CHECK で更新後も自社求人に制限）
CREATE POLICY "job_postings_storage_update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'job-postings'
    AND EXISTS (
      SELECT 1 FROM job_postings
      WHERE job_postings.id = (storage.foldername(name))[1]
      AND job_postings.company_id = public.requesting_user_company_id()
    )
  ) WITH CHECK (
    bucket_id = 'job-postings'
    AND EXISTS (
      SELECT 1 FROM job_postings
      WHERE job_postings.id = (storage.foldername(name))[1]
      AND job_postings.company_id = public.requesting_user_company_id()
    )
  );

-- DELETE: 自社求人フォルダのみ
CREATE POLICY "job_postings_storage_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'job-postings'
    AND EXISTS (
      SELECT 1 FROM job_postings
      WHERE job_postings.id = (storage.foldername(name))[1]
      AND job_postings.company_id = public.requesting_user_company_id()
    )
  );

-- ----- messages bucket -----
-- SELECT: チャット参加者のみ閲覧可
-- パス: {chatRoomId}/{messageId}/{filename}.{ext}
CREATE POLICY "messages_storage_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'messages'
    AND EXISTS (
      SELECT 1 FROM chat_rooms
      WHERE chat_rooms.id = (storage.foldername(name))[1]
      AND public.requesting_user_id() = ANY(chat_rooms.participant_user_ids)
    )
  );

-- INSERT: チャット参加者のみ書き込み可
CREATE POLICY "messages_storage_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'messages'
    AND EXISTS (
      SELECT 1 FROM chat_rooms
      WHERE chat_rooms.id = (storage.foldername(name))[1]
      AND public.requesting_user_id() = ANY(chat_rooms.participant_user_ids)
    )
  );

-- UPDATE: チャット参加者のみ（WITH CHECK で更新後も参加チャットに制限）
CREATE POLICY "messages_storage_update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'messages'
    AND EXISTS (
      SELECT 1 FROM chat_rooms
      WHERE chat_rooms.id = (storage.foldername(name))[1]
      AND public.requesting_user_id() = ANY(chat_rooms.participant_user_ids)
    )
  ) WITH CHECK (
    bucket_id = 'messages'
    AND EXISTS (
      SELECT 1 FROM chat_rooms
      WHERE chat_rooms.id = (storage.foldername(name))[1]
      AND public.requesting_user_id() = ANY(chat_rooms.participant_user_ids)
    )
  );

-- DELETE: チャット参加者のみ
CREATE POLICY "messages_storage_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'messages'
    AND EXISTS (
      SELECT 1 FROM chat_rooms
      WHERE chat_rooms.id = (storage.foldername(name))[1]
      AND public.requesting_user_id() = ANY(chat_rooms.participant_user_ids)
    )
  );
