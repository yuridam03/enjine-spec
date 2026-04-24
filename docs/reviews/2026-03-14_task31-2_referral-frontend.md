# Code Review: タスク31-2 紹介機能フロントエンド

**Reviewer**: codex-delegate (code-reviewer)
**Date**: 2026-03-14

## 重大な問題
- なし

## 改善推奨（対応済み）
- [ReferralSection.tsx] LINE共有URLのベースを `window.location.origin` に依存 → `NEXT_PUBLIC_APP_URL` を優先しフォールバックに変更済み
- [ReferralList.tsx] 401/403時にログイン導線がない → `/auth/login` へリダイレクト追加済み
- [register/page.tsx] `invite` が配列で渡された場合に `ref` が優先される → `hasInvite` で存在チェックに変更済み

## 軽微
- なし

## 総評
致命的問題なし。共有URL生成元と認証エラー導線を修正し品質確保済み。
