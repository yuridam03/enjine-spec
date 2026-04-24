ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS website_url text,
  ADD COLUMN IF NOT EXISTS instagram_url text,
  ADD COLUMN IF NOT EXISTS x_url text,
  ADD COLUMN IF NOT EXISTS facebook_url text,
  ADD COLUMN IF NOT EXISTS capital_amount bigint,
  ADD COLUMN IF NOT EXISTS founded_year smallint,
  ADD COLUMN IF NOT EXISTS employee_count integer,
  ADD COLUMN IF NOT EXISTS service_area_prefectures text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS business_category_large_codes text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS business_category_small_codes text[] NOT NULL DEFAULT '{}';
