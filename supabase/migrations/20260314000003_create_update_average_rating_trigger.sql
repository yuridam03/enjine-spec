-- average_rating 自動再計算トリガー
-- reviews テーブルへの INSERT 時に、ターゲット企業の average_rating を再計算する

CREATE OR REPLACE FUNCTION update_company_average_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE companies
  SET average_rating = (
    SELECT COALESCE(ROUND(AVG(rating)::NUMERIC, 1), 0)
    FROM reviews
    WHERE target_company_id = NEW.target_company_id
  )
  WHERE id = NEW.target_company_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_update_average_rating
  AFTER INSERT ON reviews
  FOR EACH ROW
  EXECUTE FUNCTION update_company_average_rating();

-- 既存レビューがある場合に備え、全企業の average_rating を再計算
UPDATE companies c
SET average_rating = COALESCE(
  (SELECT ROUND(AVG(r.rating)::NUMERIC, 1) FROM reviews r WHERE r.target_company_id = c.id),
  0
);
