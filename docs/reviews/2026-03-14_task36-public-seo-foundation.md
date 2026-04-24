# Code Review: Task 36 — 公開SEO基盤実装

## codex-delegate (code-reviewer) — 2026-03-14

### 重大な問題（修正済み）
1. `PUBLIC_PROJECT_SELECT` に `created_at`/`company_id`/`created_by_user_id` 等の必須カラムが欠落 → `PublicProjectDetail` で `Invalid Date` 表示
   - **対応**: `PUBLIC_PROJECT_SELECT` と `PublicProjectData` 型に必要カラムを追加

2. 公開ビューで「案件検索に戻る」リンクが表示され、`/projects/search`（認証必須）へ誘導していた
   - **対応**: `PublicProjectDetail` に `showBackLink` prop を追加、公開ビューでは `false` を指定

### 改善推奨
- 認証済みユーザー向け `generateMetadata` で案件存在チェックなし → 404でもメタが設定される（軽微、将来改善）

### 総評
公開SEOのルート設計は妥当。データ型の不整合を修正済みで品質安定。
