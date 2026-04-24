# Code Review: Task 30-1 Review/Rating API

**日付:** 2026-03-14
**レビュアー:** codex-delegate (code-reviewer)
**対象:** src/lib/reviews/, src/app/api/reviews/, src/app/api/companies/[id]/reviews/, src/app/api/projects/[id]/review-status/

## 重大な問題（修正済み）

- **opposite side rule 未適用**: 承認済み応募企業が他の応募企業をレビューできるバグ → 案件投稿企業⇔承認済み応募企業の対面ルールを適用

## 改善推奨（修正済み）

- **Supabase エラーハンドリング**: project/company の `.single()` 結果でエラーを無視していた → `error` を明示的にチェックし、DB障害時は 500 + ログ出力
- **cursor バリデーション**: `.or()` に cursor を直接展開 → ISO日時 + プレフィックスID 形式のバリデーション追加
- **通知エラー握り潰し**: `.catch(() => {})` → `.catch((err) => console.error(...))` に変更

## 軽微

- trigger は INSERT のみ（レビューは不変データのため UPDATE/DELETE は不要）

## 総評

Plan に忠実な実装。opposite side rule 修正後は堅牢。
