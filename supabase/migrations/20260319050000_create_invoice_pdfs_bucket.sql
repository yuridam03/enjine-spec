INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'invoices',
  'invoices',
  false,
  8388608,
  ARRAY['application/pdf']::text[]
)
ON CONFLICT (id) DO NOTHING;
