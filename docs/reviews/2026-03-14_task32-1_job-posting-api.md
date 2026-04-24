# Code Review: Task 32-1 求人CRUD API・バックエンド

**Reviewer**: codex-delegate (code-reviewer / GPT-5.2)
**Date**: 2026-03-14

## Critical Issues
- None

## Warnings (全6件・修正済み)
1. **W1 reference-number.ts:23** — `single()` がDB取得エラーを無視し 00001 を返す → `maybeSingle()` + エラーハンドリング追加
2. **W2 route.ts:47** — `status=under_review` 直接作成時に管理者通知が飛ばない → `createNotificationsForAdmins` 追加
3. **W3 route.ts:97** — UNIQUE競合判定が `error.message` のみ → `error.details` も含めて判定
4. **W4 route.ts:79** — Draft作成時に `job_type` がデフォルト `full_time` で保存されサブミット時の未入力検出を隠す → isDraft時は空文字に変更
5. **W5 validation.ts:122,227** — Draft/Submit optional fields が非文字列型をサイレントにスキップ → 型チェック追加
6. **W6 validation.ts:274** — `station` はDB上 nullable だが `validateUpdateJobPostingInput` で null 不許可 → `nullableStringFields` に移動

## Suggestions
- submit/route.ts:89 — `createNotificationsForAdmins` 失敗時のログに job posting id を含めるとトレース容易（fire-and-forget のため現状維持）

## Missing Tests (指摘あり・API統合テスト範囲)
- under_review 直接作成時の通知テスト
- reference number 競合リトライテスト
- rejected→draft リセット時の rejection_reason null 化テスト

※ 上記はAPI統合テスト（E2Eまたはリクエストモック）で対応すべき範囲。lib層のユニットテスト（69件）は全通過。

## Overall Assessment
Projectsパターン踏襲で整合性は高い。指摘6件を全て修正済み。notification templateにjob_posting_submitted追加。
