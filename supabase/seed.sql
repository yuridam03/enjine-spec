-- Seed data for local development
-- Minimal dataset: 3 companies, 5 users, 2 projects, construction records
-- Uses Stripe-style prefix IDs: {prefix}_SEED{18-digit zero-padded number}

-- =====================================================================
-- Companies (3 companies: 2 active, 1 provisional)
-- =====================================================================

INSERT INTO companies (id, name, address, contact_info, construction_license_number, strengths, specialties, status, receiving_interest, referral_code, average_rating)
VALUES
  ('cmp_SEED000000000000000001', '山田建設株式会社', '東京都渋谷区神宮前1-1-1', '03-1111-1111', '東京都知事許可(般-5)第123456号', '木造住宅に特化した熟練の技術者集団', '木造建築・リフォーム', 'active', 'urgent', 'YAMADA001', 4.5),
  ('cmp_SEED000000000000000002', '鈴木電気工事有限会社', '大阪府大阪市中央区本町2-2-2', '06-2222-2222', '大阪府知事許可(般-3)第789012号', '電気工事のプロフェッショナル', '電気工事・設備工事', 'active', 'soon', 'SUZUKI001', 3.8),
  ('cmp_SEED000000000000000003', '新興建設合同会社', '福岡県福岡市博多区博多駅前3-3-3', '092-3333-3333', NULL, NULL, NULL, 'provisional', 'if_timing', 'SHINKO001', 0);

-- =====================================================================
-- Users (5 users across 3 companies)
-- =====================================================================

INSERT INTO users (id, company_id, line_user_id, display_name, phone_number, phone_verified, role, job_category, qualifications)
VALUES
  ('usr_SEED000000000000000001', 'cmp_SEED000000000000000001', 'U_yamada_taro', '山田太郎', '090-1111-0001', true, 'admin', '大工', ARRAY['一級建築士', '木造建築物の組立て等作業主任者']),
  ('usr_SEED000000000000000002', 'cmp_SEED000000000000000001', 'U_yamada_jiro', '山田次郎', '090-1111-0002', true, 'member', '大工', ARRAY['二級建築士']),
  ('usr_SEED000000000000000003', 'cmp_SEED000000000000000002', 'U_suzuki_ichiro', '鈴木一郎', '090-2222-0001', true, 'admin', '電気工事士', ARRAY['第一種電気工事士', '電気主任技術者']),
  ('usr_SEED000000000000000004', 'cmp_SEED000000000000000002', 'U_suzuki_hanako', '鈴木花子', '090-2222-0002', true, 'member', '電気工事士', ARRAY['第二種電気工事士']),
  ('usr_SEED000000000000000005', 'cmp_SEED000000000000000003', 'U_shinko_saburo', '新興三郎', '090-3333-0001', true, 'admin', '配管工', ARRAY[]::TEXT[]);

INSERT INTO user_auth_providers (user_id, provider, provider_user_id, display_name)
VALUES
  ('usr_SEED000000000000000001', 'line', 'U_yamada_taro', '山田太郎'),
  ('usr_SEED000000000000000002', 'line', 'U_yamada_jiro', '山田次郎'),
  ('usr_SEED000000000000000003', 'line', 'U_suzuki_ichiro', '鈴木一郎'),
  ('usr_SEED000000000000000004', 'line', 'U_suzuki_hanako', '鈴木花子'),
  ('usr_SEED000000000000000005', 'line', 'U_shinko_saburo', '新興三郎');

-- =====================================================================
-- Construction Records (sample work history)
-- =====================================================================

INSERT INTO construction_records (user_id, content, count, years_of_experience)
VALUES
  ('usr_SEED000000000000000001', '木造住宅新築', 150, 20),
  ('usr_SEED000000000000000001', 'マンション大規模修繕', 30, 10),
  ('usr_SEED000000000000000002', '木造住宅新築', 50, 5),
  ('usr_SEED000000000000000003', '電気設備工事', 200, 15),
  ('usr_SEED000000000000000003', '太陽光パネル設置', 80, 8);

-- =====================================================================
-- Projects (2 projects from active companies)
-- =====================================================================

INSERT INTO projects (id, company_id, created_by_user_id, title, description, required_job_categories, required_headcount, location, start_date, end_date, compensation, required_qualifications, status)
VALUES
  ('prj_SEED000000000000000001', 'cmp_SEED000000000000000001', 'usr_SEED000000000000000001', '渋谷区マンション改修工事', '渋谷区内のマンション大規模修繕工事。外壁塗装、防水工事、電気設備更新を含む。', ARRAY['大工', '電気工事士', '防水工'], 5, '東京都渋谷区神南1-2-3', '2026-04-01', '2026-09-30', '日当25,000円〜35,000円', ARRAY['二級建築士'], 'published'),
  ('prj_SEED000000000000000002', 'cmp_SEED000000000000000002', 'usr_SEED000000000000000003', '新築オフィスビル電気工事', '大阪市内のオフィスビル新築に伴う電気設備工事一式。', ARRAY['電気工事士'], 3, '大阪府大阪市北区梅田1-1-1', '2026-05-01', '2026-12-31', '月給40万円〜50万円', ARRAY['第一種電気工事士'], 'published');

-- =====================================================================
-- Admin Users (development only — DO NOT use in production)
-- Login: admin@enjine.local / admin123456
-- =====================================================================

INSERT INTO admin_users (id, email, password_hash, display_name, role)
VALUES
  ('adm_SEED000000000000000001', 'admin@enjine.local', '$2b$12$WuCtSpYbGsYZpor9aBAo6u.BJTjm3UZTnUljkkr/TuHtNZK9qKpFK', '管理者テスト', 'super_admin');
