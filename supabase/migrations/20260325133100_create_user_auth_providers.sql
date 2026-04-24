-- Create canonical auth provider table and backfill legacy auth identifiers.

CREATE TABLE user_auth_providers (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('uap')
    CHECK (id ~ '^uap_[A-Za-z0-9]{22}$'),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('line', 'google', 'apple')),
  provider_user_id TEXT NOT NULL,
  email TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  display_name TEXT,
  avatar_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_user_id),
  UNIQUE (user_id, provider)
);

CREATE INDEX idx_user_auth_providers_user_id ON user_auth_providers(user_id);
CREATE INDEX idx_user_auth_providers_email_lower
  ON user_auth_providers (lower(email))
  WHERE email IS NOT NULL;

CREATE TRIGGER set_user_auth_providers_updated_at
  BEFORE UPDATE ON user_auth_providers
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE user_auth_providers ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE user_auth_providers FROM anon, authenticated;
GRANT SELECT ON TABLE user_auth_providers TO authenticated;
GRANT ALL ON TABLE user_auth_providers TO service_role;

CREATE POLICY "user_auth_providers_select" ON user_auth_providers
  FOR SELECT USING (
    user_id = public.requesting_user_id()
  );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT 'line'::TEXT AS provider, line_user_id AS provider_user_id
      FROM users
      WHERE line_user_id IS NOT NULL

      UNION ALL

      SELECT 'google'::TEXT AS provider, google_id AS provider_user_id
      FROM users
      WHERE google_id IS NOT NULL

      UNION ALL

      SELECT 'apple'::TEXT AS provider, apple_id AS provider_user_id
      FROM users
      WHERE apple_id IS NOT NULL
    ) legacy_auth_identifiers
    GROUP BY provider, provider_user_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Duplicate auth provider identifiers detected while backfilling user_auth_providers';
  END IF;
END;
$$;

INSERT INTO user_auth_providers (
  user_id,
  provider,
  provider_user_id,
  display_name,
  avatar_url,
  metadata,
  last_used_at
)
SELECT
  id,
  'line',
  line_user_id,
  display_name,
  avatar_url,
  jsonb_build_object(
    'migrated_from', 'users.line_user_id',
    'migrated_at', transaction_timestamp()
  ),
  transaction_timestamp()
FROM users
WHERE line_user_id IS NOT NULL;

INSERT INTO user_auth_providers (
  user_id,
  provider,
  provider_user_id,
  email,
  email_verified,
  display_name,
  avatar_url,
  metadata,
  last_used_at
)
SELECT
  id,
  'google',
  google_id,
  email,
  TRUE,
  display_name,
  avatar_url,
  jsonb_build_object(
    'migrated_from', 'users.google_id',
    'migrated_at', transaction_timestamp()
  ),
  transaction_timestamp()
FROM users
WHERE google_id IS NOT NULL;

INSERT INTO user_auth_providers (
  user_id,
  provider,
  provider_user_id,
  email,
  email_verified,
  display_name,
  avatar_url,
  metadata,
  last_used_at
)
SELECT
  id,
  'apple',
  apple_id,
  email,
  TRUE,
  display_name,
  avatar_url,
  jsonb_build_object(
    'migrated_from', 'users.apple_id',
    'migrated_at', transaction_timestamp()
  ),
  transaction_timestamp()
FROM users
WHERE apple_id IS NOT NULL;
