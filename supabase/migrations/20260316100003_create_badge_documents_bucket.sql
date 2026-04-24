-- バッジ申請書類用ストレージバケット
-- パス構造: {applicationId}/{filename}.{ext}
-- アクセス: service_role のみ（RLS で public アクセスなし）
-- 書類は審査完了後に即削除

INSERT INTO storage.buckets (id, name, public)
VALUES ('badge-documents', 'badge-documents', false)
ON CONFLICT (id) DO NOTHING;

-- RLS: 管理者のみダウンロード可（Signed URL 経由）
-- アップロードは API Route から service_role で実行
-- ポリシーは設定しない（全て service_role 経由）
