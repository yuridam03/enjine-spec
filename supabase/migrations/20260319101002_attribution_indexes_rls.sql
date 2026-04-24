-- Migration 55-1c: Indexes and RLS for attribution tables

CREATE INDEX idx_attributions_source_type ON attributions(source_type);
CREATE INDEX idx_attributions_utm_source_medium_campaign
  ON attributions(utm_source, utm_medium, utm_campaign);
CREATE INDEX idx_attributions_referrer_domain ON attributions(referrer_domain);
CREATE INDEX idx_attributions_referral_code ON attributions(referral_code);
CREATE INDEX idx_attributions_session_key ON attributions(session_key);
CREATE INDEX idx_attribution_user_links_user_id ON attribution_user_links(user_id);
CREATE INDEX idx_attribution_user_links_linked_at ON attribution_user_links(linked_at);

ALTER TABLE attributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE attribution_user_links ENABLE ROW LEVEL SECURITY;
