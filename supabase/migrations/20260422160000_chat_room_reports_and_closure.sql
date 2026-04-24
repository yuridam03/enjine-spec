-- Chat room: read-only after approved closure; user reports; mutual closure requests

ALTER TABLE chat_rooms
  ADD COLUMN IF NOT EXISTS messaging_closed_at TIMESTAMPTZ;

COMMENT ON COLUMN chat_rooms.messaging_closed_at IS 'When set, participants may read messages but cannot send new ones.';

CREATE TABLE chat_room_reports (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('crpt')
    CHECK (id ~ '^crpt_[A-Za-z0-9]{22}$'),
  chat_room_id TEXT NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
  reporter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reporter_company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  reported_company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('harassment', 'inappropriate', 'other')),
  detail TEXT NOT NULL DEFAULT '',
  admin_status TEXT NOT NULL CHECK (admin_status IN ('unreviewed', 'in_progress', 'completed')) DEFAULT 'unreviewed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_chat_room_reports_room ON chat_room_reports(chat_room_id);
CREATE INDEX idx_chat_room_reports_admin_status ON chat_room_reports(admin_status);
CREATE INDEX idx_chat_room_reports_created ON chat_room_reports(created_at DESC);

CREATE TRIGGER chat_room_reports_updated_at
  BEFORE UPDATE ON chat_room_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE chat_room_closure_requests (
  id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('clsr')
    CHECK (id ~ '^clsr_[A-Za-z0-9]{22}$'),
  chat_room_id TEXT NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
  requester_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requester_company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_chat_room_closure_one_pending
  ON chat_room_closure_requests(chat_room_id)
  WHERE status = 'pending';

CREATE INDEX idx_chat_room_closure_requests_room ON chat_room_closure_requests(chat_room_id);
