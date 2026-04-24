-- phone_number を nullable に変更
-- LINE ログイン時点では電話番号が未取得（SMS 認証はタスク 5 で実装）
ALTER TABLE users ALTER COLUMN phone_number DROP NOT NULL;
