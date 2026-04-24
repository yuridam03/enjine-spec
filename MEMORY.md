# MEMORY.md — 掟の補遺

## 設計判断（変えるな。変えるならNaoki承認）
- referrals: service_role経由のみ（RLSポリシーなし）
- user_availability: SELECT全ユーザー可、CUDは自分のみ
- messagesバケット: PDF許可
- 開発時Supabase: CLI使用（クラウドではない）
- Prefix ID移行済み（全テーブル）
- Google/Apple認証: user_auth_providers テーブル新設、upsert_social_user RPC
- SameSite=None+Secure: Apple form_post対応で必須
- Tailwindカラーパレット: ジン裁量

## 掟
- インフラ・ツール・接続情報・外部サービス設定はTOOLS.mdに書け。MEMORY.mdには書くな

## 教訓
- ACP「死亡確認」は `subagents list` だけで判断するな。`ps aux | grep codex-acp` で OS プロセスを必ず確認しろ。sessions.json のエントリ削除とプロセス kill は非同期。session が消えてもプロセスは生きている
- ACPを始末する時は `kill -9` でプロセスを殺してから `git checkout` しろ。順序を逆にするとプロセスがファイルを再生成する
- ウォッカの実行結果をDiscordにそのまま貼るな。俺が要約して報告しろ
- MEMORY.mdにタスク進捗を書くな。Notionの仕事だ。ここは掟だけ
- ACP初動60秒沈黙は正常（コンテキスト読み込み）。殺すな
- 10タスク一気のcodexレビューはコンテキスト超過で失敗しうる。分割しろ
- ExitPlanModeは非インタラクティブACPで詰む
- Phase 4 Planファイル不在事故: Notionステータスとディスク実態が乖離した。信用するな、ファイルを確認しろ
- Planファイル実在保証: ACP Plan作成時、Notion更新前に `git show HEAD:<path>` でcommit済みを検証しろ。HEARTBEATでもPlan作成済タスクのファイル実在を定期照合しろ
- Notion APIはpage_size:100でも全件取れるとは限らない。has_more/next_cursorを必ず確認してページネーションしろ
- Notionタスク名・Planファイル列・ディスクファイル名は一貫したキーで照合しろ。番号だけでgrepして「存在しない」と断定するな
- codex review runner 配下では `npm run test` が macOS Keychain 由来の `SecItemCopyMatching failed -50` で落ちることがある。通常 shell の直接実行結果と切り分けろ

## 未解決事項
- Apple Developer Program加入状況、Google Cloud Console設定（本番キー必要）
