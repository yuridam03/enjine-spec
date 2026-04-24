# Code Review: Task 37 企業紹介ページ自動生成

## 重大な問題（修正済み）
- `users.qualifications` がDB上 `null` 可能だが `PublicMemberData` で `string[]` 固定 → `fetchCompanyMembers` で `?? []` に正規化して修正

## 改善推奨
- `NEXT_PUBLIC_BASE_URL` 未設定時に例外で落ちる → Plan通りの仕様（未設定はビルド失敗させる方針）のため対応不要

## 軽微
- `photo_urls` のDB型 `string[] | null` と `PublicCompanyData` の `string[]` の不整合 → 既存コード（Task 36）の問題のため今回はスコープ外

## 総評
qualifications null 正規化を修正し、重大なクラッシュの芽を除去。品質良好。
