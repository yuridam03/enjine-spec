# Code Review: Task 29-3 企業側UI・バッジ・Cron・テスト

## 重大な問題
- なし

## 改善推奨（修正済み）
- `apply/route.ts`: 期限切れ verified 企業が再申請できない問題 → expires_at チェック追加で解決
- `search_rpc.sql`: antiSocialChecked フィルタが期限切れ企業を除外しない → WHERE に expires_at 条件追加
- `AntiSocialCheckSection`: 期限切れ時に「認証済み」表示 → 「期限切れ」表示 + 再申請ボタン導線を追加

## 軽微
- なし

## 総評
期限切れ処理の本筋は正しく実装されており、レビュー指摘の整合性問題も修正済み。
