# Code Review: Task 30-2 Review/Rating Frontend

**日付:** 2026-03-14
**レビュアー:** codex-delegate (code-reviewer)
**対象:** StarRating, ReviewForm, ReviewPrompt, ReviewList, 通知UI, ページ統合

## 重大な問題
- なし

## 改善推奨（修正済み）
1. **ReviewList: cursor URL エンコード** — `|` を含む cursor が URL で崩れる → `encodeURIComponent()` 追加
2. **ReviewList: companyId 変更時の state リセット** — 旧データが一瞬表示される → useEffect 冒頭で state 初期化
3. **ReviewForm: コメント文字数制限の UI 強制** — 1000文字超過時の送信抑止 + 赤文字表示追加
4. **ReviewPrompt: 投稿成功後の再フェッチ** — 投稿済みレビューを即座に表示するため fetchStatus() 再実行

## 軽微
- なし

## 総評
致命的な欠陥なし。ページング URL と state リセットの 2 点を修正済み。
