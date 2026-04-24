-- Migration 55-1a: Create attributions table

CREATE TABLE attributions (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('attr')
    CHECK (id ~ '^attr_[A-Za-z0-9]{22}$'),
  source_type VARCHAR(20) NOT NULL
    CHECK (source_type IN ('referral', 'seo', 'paid', 'direct', 'unknown')),
  touchpoint_type VARCHAR(20) NOT NULL
    CHECK (touchpoint_type IN ('first_touch', 'latest_touch')),
  referral_code VARCHAR(64),
  utm_source VARCHAR(255),
  utm_medium VARCHAR(255),
  utm_campaign VARCHAR(255),
  utm_term VARCHAR(255),
  utm_content VARCHAR(255),
  referrer_url VARCHAR(2048),
  referrer_domain VARCHAR(255),
  landing_page VARCHAR(2048) NOT NULL,
  landing_path VARCHAR(1024),
  search_keyword VARCHAR(255),
  user_agent VARCHAR(1024),
  device_type VARCHAR(32),
  browser_name VARCHAR(64),
  os_name VARCHAR(64),
  click_id VARCHAR(255),
  session_key VARCHAR(128),
  attributed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_attributions_updated_at
  BEFORE UPDATE ON attributions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
