---
name: acp-init
description: ACP タスク開始時の初期化。参照必須ドキュメントの確認と既存コード規約の把握を行う
disable-model-invocation: false
---

# /acp-init スキル

ACP タスク開始時に必ず実行する初期化手順。

## 実行手順

### 1. 参照必須ドキュメントの確認

以下を参照しろ:
1. `docs/plans/` — 過去の設計判断（最優先）
2. `pre_infomation/pre_data/requirements.md` — 要件定義
3. `pre_infomation/pre_data/design.md` — システム設計・DBスキーマ
4. `pre_infomation/pre_data/task.md` — 実装計画

requirements.md と design.md からの逸脱は禁止。

### 2. 既存コード規約の確認

実装・Plan作成の前に、既存コードの規約を確認しろ:
- ルーティング: 既存の動的ルートのslug名（[id], [companyId]等）を確認し、同じ規約に従え
- 命名規約: 既存のファイル名・変数名・関数名のパターンに合わせろ
- ディレクトリ構造: 既存の配置パターンを踏襲しろ

独自の命名を勝手に作るな。既存に合わせろ。

### 3. 出力制御（厳守）

**中間思考・推論過程を一切出力するな。結論だけ述べろ。**

- ツール呼び出し間のテキスト出力を禁止する。「Now let me...」「Let me check...」「I'll...」等の進捗ナレーション不要
- 調査過程・読んだファイル一覧・試行錯誤のログを出力するな
- 最終結果のみを簡潔に返せ（3行以内が目安）
- どうしてもツール間にテキストが必要な場合は1行以内にしろ
