# Plan: 案件投稿時に画像・ファイル添付機能追加（任意）

## 概要

案件（`projects`）の新規投稿フォームに画像・ファイル（PDF等）の添付機能を追加する。必須項目ではなく任意。

## 現状

- `projects` テーブルに添付ファイル用のカラムが存在しない
- `job_postings` には `image_urls text[]` があるが `projects` にはない
- Supabase Storage に `projects` バケットがない（`companies`, `job-postings`, `messages` は存在）

## DBマイグレーション

```sql
ALTER TABLE projects
  ADD COLUMN image_urls text[] DEFAULT '{}',
  ADD COLUMN file_urls text[] DEFAULT '{}';
```

## Supabase Storage

`projects` バケットを新設:
- 最大ファイルサイズ: 8MB
- 許可MIMEタイプ: `image/*`, `application/pdf`
- パス規則: `projects/${companyId}/${projectId}/${filename}`

## フロント変更

### src/components/projects/ProjectForm.tsx

- 画像アップロードセクションを任意項目として追加（`JobPostingImageUpload` 相当のコンポーネントを流用）
- ファイル（PDF等）アップロードセクションを任意項目として追加
- 作成後に `project_id` が確定してからアップロード、または仮パスでアップロード後に移動

### src/components/projects/ProjectDetail.tsx / PublicProjectDetail.tsx

- `image_urls` の画像ギャラリー表示
- `file_urls` のファイルダウンロードリンク表示

## API変更

- `src/app/api/projects/route.ts`: `image_urls`, `file_urls` の受け取りと保存
- `src/app/api/projects/[id]/route.ts`: 更新時の同フィールド対応

## テスト

- ProjectForm のファイルアップロードバリデーション

## 注意

- 既存の案件データは `image_urls=[]`, `file_urls=[]` で後方互換
- バケット作成は Supabase CLI マイグレーションで行う
