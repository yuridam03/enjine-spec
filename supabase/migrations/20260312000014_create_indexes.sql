-- Migration 14: Create all indexes (design.md 準拠)

CREATE INDEX idx_users_company_id ON users(company_id);
CREATE INDEX idx_users_line_user_id ON users(line_user_id);
CREATE INDEX idx_construction_records_user_id ON construction_records(user_id);
CREATE INDEX idx_projects_company_id ON projects(company_id);
CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_applications_project_id ON applications(project_id);
CREATE INDEX idx_messages_chat_room_id ON messages(chat_room_id);
CREATE INDEX idx_notifications_user_id_is_read ON notifications(user_id, is_read);
CREATE INDEX idx_job_postings_status ON job_postings(status);
CREATE INDEX idx_companies_receiving_interest ON companies(receiving_interest, receiving_interest_set_at);
CREATE INDEX idx_companies_status ON companies(status);
