# HEARTBEAT.md

以下を確認し、該当するものがあれば対応する。何もなければ HEARTBEAT_OK。

## 実行手順

### 1. 稼働中ACPの進捗確認（最優先）

稼働中のACPがあるか確認しろ:
```
subagents list
```

- **稼働中のACPがある場合**:
  1. `sessions_history`（sessionKey指定、limit: 5）で直近の出力を取得
  2. 何をやっているか・どこまで進んでいるかを **3行以内** で要約
  3. 報告に含めろ（「稼働中ACP: <タスク名> — <進捗要約>」）
  4. 生ログを会話や Discord に貼るな。要約だけだ
  5. ただし毎回 Discord に投稿するな。以下で「長時間無音」の時だけ進捗報告を出せ:

```bash
python3 scripts/acp/progress_watchdog.py due --threshold-minutes 10
```

- `due` が空なら通常の HEARTBEAT 内部確認だけで終えろ
- `due` が1件以上ある場合だけ Discord に 1回投稿しろ
- 投稿内容は `run_id` / `plan_path` / `last_ts` / 「まだ動作中と判断している根拠」を **3行以内** で短く要約しろ
- 投稿後は対象 run_id ごとに記録しろ:

```bash
python3 scripts/acp/progress_watchdog.py mark-announced --run-id <RUN_ID>
```

- 同じ run_id について 10 分以内に繰り返し進捗投稿するな
- `subagents list` が空でも、それだけで死亡と断定するな。次を実行しろ:

```bash
python3 scripts/acp/codex_acp_runtime_status.py
```

- `unfinished_streams` または `processes` があれば、「孤立して生存中のACPがある」と扱え
- `subagents list` が空、かつ `unfinished_streams` も空、かつ `processes` も空のときだけ「稼働中ACPなし」とみなせ
- completion queue から次タスク投入候補を取って spawn する場合は、**spawn の直前に必ず** 次を実行しろ:

```bash
python3 scripts/acp/reset_codex_acp_sessions.py
```

- 新しい `codex` ACP を投げるたびに fresh session 化しろ
- `reset_codex_acp_sessions.py` を省略して既存 `agent:codex:acp:*` を使い回すな
- 稼働中ACPがない場合は、孤立 process を dry-run で確認しろ:

```bash
python3 scripts/acp/cleanup_orphan_codex_acp.py --dry-run
```

- `recent unfinished ACP stream exists` の場合は触るな
- `candidate_processes` があり、未完了 stream がない場合は cleanup を実行し、kill した PID 数を報告に含めろ:

```bash
python3 scripts/acp/cleanup_orphan_codex_acp.py
```

### 2. セッショントークン状況

自分のDiscordセッションのトークン使用率を確認しろ。以下のコマンドで取得:
```bash
openclaw sessions --agent gin --json
```

- **50%以上**: 報告に含めろ（「コンテキスト使用率: XX%」）
- **70%以上**: 警告として報告し、セッションリセットの必要性を伝えろ
- **50%未満**: 報告不要

### 3. Notion タスク管理DB 確認

- HEARTBEAT では Notion の**読み取りと報告だけ**を行え。ステータス更新、Planファイル列更新、archive/create は禁止。
- Notion 参照は必ず `scripts/acp/acpctl notion-query ...` を使え。Notionスキル、raw `curl`、生 JSON、全件 JSON、長い API レスポンスは禁止。
- 件数・全体把握:

```bash
scripts/acp/acpctl notion-query task-counts --phase "Phase 4"
```

- タスク一覧の要約取得:

```bash
scripts/acp/acpctl notion-query task-list --status "Plan未作成"
```

- 必要な存在確認や絞り込みだけ追加しろ。`--limit` は「先頭だけ見たい」とき以外は付けるな。
- 「Plan未作成」のタスクがあれば、Phase順・タスク番号順で次に着手すべきPlan作成を提案する
- **Plan 作成は実装よりも優先。** Plan がないタスクの実装を提案するな
- ステータスに疑問や乖離があれば**報告のみ**。自分で直すな。

### 4. docs/plans/ 整合性

- 新規ファイルがあれば内容を把握し、報告する
- `docs/plans/` は原則全 tracked とみなせ。`untracked` は一時状態ではなく異常として扱え
- Plan のステータスが Draft のまま放置されていれば、codex-delegate レビューを提案
- `python3 scripts/acp/audit_plan_paths.py` を実行し、Notion の `Planファイル` 列とローカル実体の乖離を確認する
- `missing` / `untracked` / `MISSING_PLAN_PATH` が1件でも出たら報告する
- Notionタスク管理DBとdocs/plans/の情報に不一致があれば**報告のみ**。修正するな

## 報告ルール

- **HEARTBEAT_OK の場合**: そのまま返答。Discordには投稿しない。
- **報告事項がある場合**: まず `message` ツールで Discord 作業チャンネルに直接投稿しろ。`gin` 自身の HEARTBEAT 報告では自分宛てメンションは不要だ。
- `message` ツールが使えない場合のみ、ローカル環境変数 `DISCORD_ACP_WEBHOOK_URL` の webhook をフォールバックとして使え。
- webhook フォールバックでは raw `curl "$DISCORD_ACP_WEBHOOK_URL"` を直打ちするな。必ず `scripts/acp/acpctl webhook-notify ...` を使え。

`message` ツールで送る場合の文面:

```text
HEARTBEAT報告だ。

<報告内容を簡潔に>
```

webhook フォールバックを使う場合の文面:

```bash
scripts/acp/acpctl webhook-notify $'HEARTBEAT報告だ。\n\n<報告内容を簡潔に>'
```

投稿後、ANNOUNCE_SKIP と返答しろ。
