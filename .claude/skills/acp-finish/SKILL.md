---
name: acp-finish
description: ACP タスク終了時の出力制御。完了報告を返す
disable-model-invocation: false
---

# /acp-finish スキル

ACP タスク終了時に必ず実行する出力制御手順。

## ルール

1. 最後の返答は **簡潔な完了報告** にしろ
   - 「何が完了したか」
   - 「結果（変更ファイル・テスト結果等）」
   - 「残課題の有無」
   要点を押さえつつ、判断に必要な詳細は省くな

2. 生ログ・実行ステップ・中間出力を返すな

3. Discord 通知は webhook で行う（タスク内で実行済み）
