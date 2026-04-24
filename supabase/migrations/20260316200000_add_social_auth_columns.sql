-- Google/Apple認証のためのカラム追加
ALTER TABLE users ALTER COLUMN line_user_id DROP NOT NULL;
ALTER TABLE users ADD COLUMN google_id TEXT UNIQUE;
ALTER TABLE users ADD COLUMN apple_id TEXT UNIQUE;
ALTER TABLE users ADD COLUMN email TEXT;

CREATE INDEX idx_users_google_id ON users(google_id);
CREATE INDEX idx_users_apple_id ON users(apple_id);
CREATE INDEX idx_users_email ON users(email);

-- email の正規化: 大小文字の違いによる重複を防止
-- email は nullable（Google/Appleでのみ設定）のため WHERE email IS NOT NULL
CREATE UNIQUE INDEX idx_users_email_lower ON users (lower(email)) WHERE email IS NOT NULL;

-- CHECK制約: 少なくとも1つのプロバイダIDが必要
ALTER TABLE users ADD CONSTRAINT users_has_auth_provider
  CHECK (line_user_id IS NOT NULL OR google_id IS NOT NULL OR apple_id IS NOT NULL);
