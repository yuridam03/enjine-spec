# Code Review: Task 28-2 Webhook + Notification

**日付:** 2026-03-14
**レビュアー:** codex-delegate (code-reviewer)
**対象:** Stripe Webhook handler + notification types/templates

## 重大な問題

- **通知送信が例外で500返却** → DB更新済みのため再試行で通知が永久欠落
  - **修正済み**: handleVerified/handleFailed の通知送信を try/catch で隔離

## 改善推奨

- **Supabase select の error 未処理** → company not found と区別不能
  - **修正済み**: selectError を明示的にチェック・ログ出力
- **sendLineNotificationsForCompany の users 取得 error 未処理**
  - **修正済み**: error ログを追加

## 軽微

- なし

## 総評

堅実な実装。通知失敗の隔離が唯一の致命的欠落だったが修正済み。
