# Code Review: Task 33-2 求人審査機能 Frontend UI

**日付:** 2026-03-14
**レビュアー:** codex-delegate (code-reviewer)

## 重大な問題 (修正済み)
- [src/app/admin/job-postings/[id]/page.tsx:80] fetchJobPosting でエラー状態がリセットされず、一度失敗すると復帰しない → `setError(null)` を fetch 開始時に追加

## 改善推奨 (修正済み)
- [src/app/admin/job-postings/page.tsx:78] 検索/タブ切替で並行 fetch の競合 → `AbortController` を追加
- [src/app/admin/job-postings/page.tsx:78] 新規 fetch 時に `nextCursor` をリセットしていない → fetch 開始時に `setNextCursor(null)` を追加

## 軽微
- [src/app/admin/job-postings/[id]/page.tsx:294] `<img>` の代わりに `next/image` 推奨（admin 画面のため許容）

## 総評
致命的なエラー固定化と fetch 競合を修正済み。全体的にクリーンな実装。
