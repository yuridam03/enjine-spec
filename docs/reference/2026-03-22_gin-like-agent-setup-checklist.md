# Gin型エージェント導入チェックリスト

別プロジェクトで `gin` のような「Discord上で進行管理し、ACP/Codex を叩いて次タスクへ回すエージェント」を作る時の最低限の注意点をまとめる。

## 1. 設定ファイル

- エージェント定義は [openclaw.json](/Users/uenoyama/.openclaw/openclaw.json) に置く
- `workspace` はそのプロジェクトのルートに向ける
- `agentDir` はエージェントごとに分ける
- `heartbeat.every` は最初から明示する
  - 進捗監視を自動化するなら `1m` 程度
  - 毎分 Discord 投稿ではなく、毎分内部チェックの意味
- 設定変更後は gateway 再起動が必要

## 2. ルールファイル

- 実際に読まれる `AGENTS.md` / `IDENTITY.md` / `HEARTBEAT.md` / `TOOLS.md` の場所を最初に確定する
- `~/.codex/skills` と `<project>/.codex/skills` が二重にあると、古い skill を読む事故が起きる
- プロジェクト固有 skill を使うなら `<project>/.codex/skills` を正にして、重複コピーを残さない
- `AGENTS.md` は同一ディレクトリに複数置けない
  - 共通ルールは親
  - 個別ルールは子ディレクトリ

## 3. 通知経路

- `gin` 自身の報告と ACP 内の通知は別経路だと認識する
  - `gin` 自身は `message` ツールで Discord に送れる
  - ACP 内通知は `curl "$DISCORD_ACP_WEBHOOK_URL"` 前提になりやすい
- 環境変数は 3 層で扱う
  - `process env`: 一時 override
  - `<project>/.env.local`: project-scoped source of truth
  - [openclaw.json](/Users/uenoyama/.openclaw/openclaw.json) の `env.vars`: machine-wide fallback
- `DISCORD_ACP_WEBHOOK_URL` はまず `<project>/.env.local` に置き、複数 project で共有してよい時だけ `env.vars` にも置く
- shell と ACP 実行環境の見え方がずれないよう、project 側の helper CLI から同じ 3 層ローダーを使わせる
- webhook 未設定時のフォールバックを使うにしても、まず正規経路を通す

## 4. Notion 連携

- 変数名は `NOTION_TOKEN` を正とし、`NOTION_INTERNAL_TOKEN` は互換 alias 扱いにする
- `NOTION_TOKEN` もまず `<project>/.env.local` を正にし、必要なら `env.vars` を fallback にする
- 参照・更新は `scripts/acp/notion_query.py` / `scripts/acp/notion_update.py` に寄せる
- Notion のページネーションを無視しない
  - `page_size: 100` は全件取得ではない
- `Plan作成済*` / `実装済` に進める前に、Plan ファイルの存在と git 管理状態を検証する

## 5. Plan ファイル運用

- タスク名を正にして、Notion のタスク番号と `docs/plans/...` の番号を合わせる
- `Notion の Planファイル列` を照合の正とする
- `docs/plans` と Notion の乖離は定期監査する
  - `python3 scripts/acp/audit_plan_paths.py`
- 欠落 Plan は「最初から無い」と決めつけず、stash 系 git オブジェクトまで見る

## 6. 次タスク投入ルール

- `System: codex ...` や ACP stream を次タスク投入のトリガーにしない
- 次タスク投入の唯一のトリガーは completion webhook にする
- 順序は必ず分ける
  - `complete -> gin announce -> 次の HEARTBEAT で spawn`
- 同一ターンで `TEXT + sessions_spawn` を返して順序保証しようとしない
  - OpenClaw では `tool_use` が先に走り、見た目の順序が崩れる

## 7. run_id

- 実装 run ごとに安定 `run_id` を発行する
  - `python3 scripts/acp/run_identity.py start --plan-path ... --workflow plan_execution`
- 中間通知・レビュー通知・完了通知のすべてに `run_id` を入れる
- 重複通知の判定は task 名ではなく `run_id` で行う

## 8. 死亡判定

- `subagents list` / `sessions.json` だけで「死んだ」と断定しない
- 必ず OS プロセスも見る
  - `python3 scripts/acp/codex_acp_runtime_status.py`
- 判定基準:
  - `unfinished_streams` あり → 実行中扱い
  - `processes` あり / `subagents` 空 → 孤立して生存中
  - `unfinished_streams` も `processes` も空 → 死亡扱い可

## 9. orphan ACP

- `session` と OS `codex-acp` process は同期していない前提で考える
- gateway 再起動や session cleanup 後に、OS process だけ残ることがある
- 定期的に dry-run し、未完了 stream がない時だけ掃除する
  - `python3 scripts/acp/cleanup_orphan_codex_acp.py --dry-run`
  - `python3 scripts/acp/cleanup_orphan_codex_acp.py`
- 動いている ACP を誤って kill しないよう、`recent unfinished ACP stream exists` の時は触らない

## 10. 進捗の見せ方

- 毎分 Discord に heartbeat を投げない
- ただし、ユーザーに「まだ動いてる？」と聞かせない
- 長時間無音の active run だけ進捗を要約して出す
  - `python3 scripts/acp/progress_watchdog.py due --threshold-minutes 10`
  - 投稿後は `mark-announced --run-id <RUN_ID>`
- 同じ run_id に対して 10 分に 1 回までに抑える

## 11. セッション管理

- skill や heartbeat ルールを変えた後は、古い `gin` / `codex ACP` session を引きずらない
- 必要に応じて `gin` の `main` / Discord session を退避して空にする
- 新しい ACP を投げる前に、古い `agent:codex:acp:*` session を掃除する運用を持つ

## 12. 最低限の初期確認

新しいプロジェクトで導入した直後に、少なくとも次を確認する。

1. `openclaw status` で heartbeat 表示が想定値になっている
2. `DISCORD_ACP_WEBHOOK_URL` と `NOTION_TOKEN` が実行環境から見える
   - 3 層の解決状態を確認できる `env-status` 相当の CLI を用意する
3. project 側 skill が本当に読まれている
4. completion webhook 到着後に、同ターンでは spawn せず次の HEARTBEAT で次タスクを投げる
5. `run_id` が中間通知から完了通知まで一貫する
6. `subagents list` が空でも `codex-acp` process が残るケースを検知できる

## 13. 失敗しやすいポイント

- heartbeat の設定値を変えたつもりで、実際には別ファイルを見ていた
- local skill と home skill の二重管理で、古いテンプレートが使われた
- completion webhook ではなく stream 完了で次タスクを投げて順序が壊れた
- `DISCORD_ACP_WEBHOOK_URL` が `gin` からは見えず、ACP からも見えない
- session が消えたので死んだと思ったら、OS process が生きていた
- Notion の `Planファイル` とローカルファイル名がズレていて誤判定した

## 14. 方針の要約

- 外から見える完了だけを正にする
- session と process を別物として扱う
- `run_id` で同一実行を追う
- 進捗は「静かすぎる時だけ」自動で出す
- 設定・skill・環境変数の実参照先を最初に固定する
