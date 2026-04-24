-- Migration 55-1b: Create attribution_user_links table

CREATE TABLE attribution_user_links (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('atul')
    CHECK (id ~ '^atul_[A-Za-z0-9]{22}$'),
  attribution_id TEXT NOT NULL REFERENCES attributions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  link_type VARCHAR(20) NOT NULL
    CHECK (link_type IN ('signup', 'login')),
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attribution_user_links_attribution_user_key UNIQUE (attribution_id, user_id)
);

CREATE UNIQUE INDEX idx_attribution_user_links_signup_user
  ON attribution_user_links(user_id, link_type)
  WHERE link_type = 'signup';
