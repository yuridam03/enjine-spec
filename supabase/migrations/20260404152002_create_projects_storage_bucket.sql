INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'projects',
  'projects',
  true,
  8388608,
  ARRAY['image/jpeg', 'image/png', 'application/pdf']::text[]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "projects_storage_select" ON storage.objects;
DROP POLICY IF EXISTS "projects_storage_insert" ON storage.objects;
DROP POLICY IF EXISTS "projects_storage_update" ON storage.objects;
DROP POLICY IF EXISTS "projects_storage_delete" ON storage.objects;

CREATE POLICY "projects_storage_select" ON storage.objects
  FOR SELECT USING (bucket_id = 'projects');

CREATE POLICY "projects_storage_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'projects'
    AND EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = (storage.foldername(name))[1]
      AND projects.company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY "projects_storage_update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'projects'
    AND EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = (storage.foldername(name))[1]
      AND projects.company_id = public.requesting_user_company_id()
    )
  ) WITH CHECK (
    bucket_id = 'projects'
    AND EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = (storage.foldername(name))[1]
      AND projects.company_id = public.requesting_user_company_id()
    )
  );

CREATE POLICY "projects_storage_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'projects'
    AND EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = (storage.foldername(name))[1]
      AND projects.company_id = public.requesting_user_company_id()
    )
  );
