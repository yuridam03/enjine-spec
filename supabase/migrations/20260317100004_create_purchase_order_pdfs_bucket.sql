-- Migration 53-4a: Create purchase-order-pdfs bucket

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'purchase-order-pdfs',
  'purchase-order-pdfs',
  false,
  8388608,
  ARRAY['application/pdf']
);

CREATE POLICY "purchase_order_pdfs_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'purchase-order-pdfs'
    AND (storage.foldername(name))[1] IN (
      SELECT id::text
      FROM companies
      WHERE id = public.requesting_user_company_id()
    )
  );
