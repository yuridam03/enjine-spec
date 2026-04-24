# ACP Support Scripts

Use `scripts/acp/acpctl` as the canonical operator entrypoint for ACP support tasks.

ACP support commands resolve secrets in this order:
- existing process environment
- `repo/.env.local`
- `~/.openclaw/openclaw.json` `env.vars`

Treat `repo/.env.local` as the project-scoped source of truth. Use `~/.openclaw/openclaw.json` `env.vars` only as a machine-wide fallback for values that are safe to share across projects.

## Entry Point

- `scripts/acp/acpctl`
  - Thin CLI wrapper around the ACP support scripts.
  - Use `scripts/acp/acpctl help` for the command list.
  - Use `scripts/acp/acpctl <command> --help` to inspect the underlying script help.
  - Prefer this wrapper for day-to-day usage so the command surface stays stable even if individual scripts move.

## Commands

- `scripts/acp/acpctl find-plans`
  - List likely relevant files from `docs/plans/` without reading the whole directory into context.
- `scripts/acp/acpctl review`
  - Run `codex-delegate` with a fixed review role.
  - Advisory-first. Always pass explicit target files after `--`.
  - `advisory` review does not add `--full-auto`; keep the delegate in its normal read-only path.
  - Limit verification with `--check "<cmd>"` instead of letting the delegate choose repo-wide checks.
  - Enforces a 360s timeout. If `timeout` / `gtimeout` is unavailable, it falls back to `python3`.
  - Supports `--json` for machine-readable `completed / timed_out / failed` gating.
  - Supports `--dry-run` to inspect the generated prompt before execution.
- `scripts/acp/acpctl reset-codex`
  - Back up and remove stale `agent:codex:acp:*` sessions before a new ACP spawn.
  - Treat this as mandatory before every new `codex` ACP spawn, not just on suspicion.
- `scripts/acp/acpctl audit-plans`
  - Compare Notion `Planファイル` paths against local files and git tracking.
  - Treat `docs/plans/` as tracked-by-default. `untracked` means an operational mismatch.
- `scripts/acp/acpctl notion-update`
  - Update, archive, or create task rows in the Notion task database.
  - Reject `Plan作成済*` / `実装済` transitions when the plan file is missing or untracked.
  - `create-task` can register intake items such as client requests as top-level `Plan未作成` tasks without requiring a numbered prefix.
  - `create-task` is intake-oriented: `--title` and `--task-content` are required, `--status` defaults to `Plan未作成`, `--priority` defaults to `中`, and `--phase` / `--category` / `--memo` / `--assignee` are optional.
- `scripts/acp/acpctl env-status`
  - Show which layer currently resolves `NOTION_TOKEN`, `NOTION_INTERNAL_TOKEN`, and `DISCORD_ACP_WEBHOOK_URL`.
  - Use this before blaming `.env.local`, OpenClaw, or the shell.
- `scripts/acp/acpctl company-audit`
  - Run company structured coverage / triage / suite from the ACP entrypoint.
  - Prefer this over direct `node scripts/legacy/...` execution during day-to-day ops.
- `scripts/acp/acpctl test-env-runtime`
  - Show the test runtime runbook, verify remote health, or deploy explicit files to the test VPS.
  - `deploy` intentionally requires explicit repo-relative file paths so a dirty worktree is not pushed wholesale by accident.
- `scripts/acp/acpctl notion-query`
  - Read Notion task rows in summarized form without dumping raw API JSON into context.
  - `task-list` returns: status, phase, category, title, plan_path, task_content, memo, parent_task, parent_plan.
- `scripts/acp/acpctl sheets-status`
  - Check whether `.sheets-config.json` exists, whether the service-account key file exists, and which spreadsheet/worker values are active.
- `scripts/acp/acpctl verification-sheets`
  - Rebuild `検証チェックリスト` and `確認テンプレ` into the current client-facing structure.
  - Use this when the columns, formulas, or copy-ready summary rows need to be restored without manually editing the spreadsheet.
- `scripts/acp/acpctl discord-export`
  - Export a Discord channel history via the token stored in `~/.openclaw/openclaw.json`.
  - Use this when client-channel requests need to be audited against spreadsheet / Notion intake state.
- `scripts/acp/acpctl discord-checklist-gap`
  - Compare exported client-channel messages against the live `検証チェックリスト` sheet.
  - Writes a machine-generated gap report under the same export directory.
- `scripts/acp/acpctl work-log`
  - Record a work-log row via the project spreadsheet integration.
  - Supports `--dry-run`; prefer that before first use in a session.
- `scripts/acp/acpctl work-log-draft`
  - Auto-generate and optionally append a 作業ログ row from `plan_execution` context.
  - Uses the Notion page, `run_id` start/end times, and commits in the run window to derive `type`, `target`, `summary`, `hours`, and `note`.
- `scripts/acp/acpctl build-log`
  - Record a build-log row via the project spreadsheet integration.
  - Use only when app/version/build values are explicit; do not invent them.
- `scripts/acp/acpctl daily-report-draft`
  - Build a richer `日報` draft from the previous report boundary, recent git commits, and current Notion implementation queue.
  - Prefer this before `daily-report`; use `--append` only after checking the draft.
- `scripts/acp/acpctl daily-report`
  - Append a row to the `日報` sheet.
- `scripts/acp/acpctl milestone`
  - Append a row to the `マイルストーン` sheet.
- `scripts/acp/acpctl schedule-task`
  - Append a row to the `実工程表` sheet using the writable planning columns only.
- `scripts/acp/acpctl estimate`
  - Append a row to the `見積もり` sheet.
- `scripts/acp/acpctl fix-request`
  - Append a row to the `修正依頼` sheet.
  - Use this for client-raised defects, correction requests, and improvement requests in addition to Notion task creation.
  - Pass `--notion-task <page-id-or-url>` so J列 `notion対応タスク` can be used for later status sync.
- `scripts/acp/acpctl fix-request-sync`
  - Synchronize `修正依頼` rows from linked Notion task status.
  - `sync` updates sheet status / 対応日 and backfills J列 `notion対応タスク` with canonical Notion URLs.
  - `link` appends extra Notion task refs when one spreadsheet row maps to multiple Notion tasks/subtasks.
  - For fully legacy rows with no Notion ref yet, `link --sheet-no <No>` can backfill J列 directly.
- `scripts/acp/acpctl client-request-intake`
  - Create the Notion task, append the `修正依頼` row, and send both webhook notifications in one command.
  - The appended `修正依頼` row should carry the created Notion URL in J列 `notion対応タスク`.
  - The client-facing webhook always sends only the fixed `依頼リストに追加しておきやした。` footer and link.
  - The client-facing webhook is intentionally delayed slightly so gin's substantive reply can appear first in the client channel.
  - This command is side-effect only. It does not start ACP by itself.
  - For actionable client requests, gin should use the returned Notion page id/url in the same turn and then run `reset-codex` + `sessions_spawn(plan_creation)` separately.
  - `--client-message` and `--client-footer-only` are backward-compatible no-ops for this command.
- `scripts/acp/acpctl qa-entry`
  - Append a row to the `質問・確定事項` sheet.
  - Use this for client questions or confirmations that should be tracked but do not require a fix-request row.
- `scripts/acp/acpctl knowledge-log`
  - Append a row to the `ログ・ナレッジ` sheet.
- `開発レポート`
  - Treat this tab as read-only aggregate output. Do not append rows manually from ACP.
- `scripts/acp/acpctl webhook-queue`
  - Scan gin's Discord work-channel session log for completion webhooks and track them as `new`, `announced`, or `spawned`.
  - Use this as the only next-task trigger source for normal ACP completion handling.
  - Treat `sender_id=1481419443044094105` + `@ジン` + `次のタスクも待ってますぜ。` as the canonical `ウォッカ completion webhook`.
  - Before any next spawn, re-read the next Notion task and route by status: `Plan未作成 -> plan_creation`, `Plan作成済（codexレビュー済） -> plan_execution`, `Plan作成済（codex未レビュー） -> hold`, `実装済/アーカイブ -> skip`.
  - Do not use it for client-intake auto-start. Client-intake plan creation should be spawned in the same turn that handled the request.
- `scripts/acp/acpctl client-request-notify`
  - Send the fixed internal webhook line for client-request intake and mirror a webhook reply back to the client channel.
  - The internal work-channel webhook includes the gin mention. The client-channel webhook must not include the gin mention unless the caller explicitly puts it in `--client-message`.
  - The default client-facing reply stays in Wokka-style wording, but without any gin mention.
  - The client-channel webhook is sent slightly later so gin's main reply can appear first when both are used in the same turn.
  - Use `--client-message` when the client-facing reply should be a full custom response instead of the default acknowledgement.
  - Use this instead of freehand `webhook-notify` when a client channel request was turned into a Notion task.
- `scripts/acp/acpctl run-id`
  - Allocate and reuse a stable `run_id` per `plan_path + workflow` so webhook notifications can be matched to the same ACP run.
- `scripts/acp/acpctl runtime-status`
  - Report unfinished ACP stream files and live `codex-acp` / `__queue-owner` OS processes together.
  - Use this before declaring an ACP dead.
- `scripts/acp/acpctl progress`
  - Select only long-running active runs that deserve a user-facing progress update.
  - Throttle repeated progress announcements by `run_id`.
- `scripts/acp/acpctl cleanup-orphans`
  - Conservatively kill orphan `codex-acp` / `__queue-owner` processes only when no unfinished ACP stream remains active.
  - Intended for periodic maintenance and post-restart cleanup.

Discord webhook notifications are no longer sent via a helper script in ACP templates. `scripts/acp/acpctl webhook-notify` is kept only for manual diagnostics and one-off local testing.

## Usage

```bash
scripts/acp/acpctl help
scripts/acp/acpctl find-plans --task-text "53-1 DBスキーマ 型定義"
scripts/acp/acpctl review plan-reviewer advisory -- docs/plans/2026-03-22_task44-1.md
scripts/acp/acpctl review code-reviewer advisory \
  --check "npm run test -- src/__tests__/unit/monitoring/logger.test.ts" \
  --check "npm run type-check" \
  -- src/lib/monitoring/logger.ts src/__tests__/unit/monitoring/logger.test.ts next.config.ts
scripts/acp/acpctl review code-reviewer advisory --dry-run -- src/app/foo.ts
scripts/acp/acpctl reset-codex --dry-run
scripts/acp/acpctl audit-plans --phase "Phase 4"
scripts/acp/acpctl notion-update update --page-id <PAGE_ID> --status "実装済"
scripts/acp/acpctl notion-update archive --page-id <PAGE_ID>
scripts/acp/acpctl notion-update create-task \
  --title "取引先要望: 企業詳細の表示文言調整" \
  --category "企業管理" \
  --task-content "EnjoyWorks から企業詳細の文言調整要望を受領" \
  --memo "client_channel=1489214706588844135 sender=EnjoyWorks"
scripts/acp/acpctl notion-update create-task \
  --title "取引先要望: 企業詳細の表示文言調整" \
  --phase "Phase 1" \
  --category "企業管理" \
  --priority "高" \
  --task-content "EnjoyWorks から企業詳細の文言調整要望を受領" \
  --memo "client_channel=1489214706588844135 sender=EnjoyWorks" \
  --assignee "ジン"
scripts/acp/acpctl sheets-status --strict
scripts/acp/acpctl work-log-draft --page-id <PAGE_ID> --plan-path "docs/plans/..." --workflow plan_execution --append --dry-run
scripts/acp/acpctl work-log -t "調査" -g "認証" -s "LINE設定確認" -h 0.5 --dry-run
scripts/acp/acpctl build-log -a TEST -p ios -v 1.0.0 -b 1 --dry-run
scripts/acp/acpctl daily-report-draft --time 20:00 --json
scripts/acp/acpctl daily-report-draft --time 20:00 --append --dry-run
scripts/acp/acpctl daily-report --time 20:00 --done "Task44完了" --next "Task45着手" --dry-run
scripts/acp/acpctl milestone --rank 1 --name "Task45完了" --type "フロント" --owner "上野山" --target-date 2026-03-24 --dry-run
scripts/acp/acpctl schedule-task --task "Task45-1" --priority 1 --start 2026-03-24 --end 2026-03-24 --status 完了 --dry-run
scripts/acp/acpctl estimate --name "通知改善" --summary "通知文面調整" --days 1 --unit-price 50000 --dry-run
scripts/acp/acpctl fix-request --kind バグ --priority 高 --content "認証不具合" --status 未着手 --notion-task "https://www.notion.so/..." --dry-run
scripts/acp/acpctl fix-request --kind 改善 --priority 中 --content "EnjoyWorks: 応募カードの表示調整" --status 未着手 --note "client_channel=1489214706588844135 requester=嶋田悠里 notion=https://www.notion.so/..." --notion-task "https://www.notion.so/..." --dry-run
scripts/acp/acpctl fix-request-sync sync --notion-page-id <PAGE_ID> --dry-run
scripts/acp/acpctl fix-request-sync link --source-notion-page-id <PAGE_ID> --append-notion-task <CHILD_PAGE_ID> --dry-run
scripts/acp/acpctl fix-request-sync link --sheet-no 4 --append-notion-task <PAGE_ID> --dry-run
scripts/acp/acpctl client-request-intake \
  --title "LINEログインで400エラー" \
  --task-content "テスト環境でLINEログイン時に400エラー。原因調査と恒久対応が必要。" \
  --task-memo "client_channel=1489214706588844135 requester=林研太 原文=LINEでログインを押すと400エラー" \
  --fix-kind バグ \
  --fix-priority 高 \
  --fix-content "EnjoyWorks: LINEログインで400エラー / 認証導線"
# gin continues in the same turn:
# 1. parse the returned id/url
# 2. reset codex ACP sessions
# 3. sessions_spawn with the existing plan_creation template
# 4. send one short gin message to the work channel after the webhook
scripts/acp/acpctl client-request-intake \
  --title "郵便番号から住所自動入力" \
  --task-content "企業登録フォームで郵便番号から住所を自動補完したいとの要望。" \
  --task-memo "client_channel=1489214706588844135 requester=林様 原文=郵便番号から住所を自動入力したい" \
  --fix-kind 改善 \
  --fix-priority 中 \
  --fix-content "EnjoyWorks: 郵便番号から住所自動入力 / 企業登録フォーム"
scripts/acp/acpctl qa-entry --kind 質問 --question "本番公開日" --status 未回答 --dry-run
scripts/acp/acpctl knowledge-log --type 運用 --event "heartbeat軽量化" --action "lightContext適用" --lesson "重い文脈を避ける" --dry-run
scripts/acp/acpctl webhook-queue sync
scripts/acp/acpctl webhook-queue next --status announced
scripts/acp/acpctl webhook-queue mark-announced --message-id <MESSAGE_ID>
scripts/acp/acpctl webhook-queue mark-spawned --message-id <MESSAGE_ID>
scripts/acp/acpctl client-request-notify \
  --title "取引先要望: 企業詳細の表示文言調整" \
  --notion-url "https://www.notion.so/..." \
  --source "#エンジョイワークス様"
scripts/acp/acpctl client-request-notify \
  --title "対応業種フィールド追加（大カテゴリ・小カテゴリ選択式）" \
  --notion-url "https://www.notion.so/..." \
  --source "#エンジョイワークス様" \
  --client-message $'ご要望ありがとうございます。\\n対応業種の項目追加は対応可能です。\\n業種一覧をご共有いただければ実装内容を確定いたします。'
scripts/acp/acpctl run-id start --plan-path "docs/plans/..." --workflow plan_execution
scripts/acp/acpctl run-id current --plan-path "docs/plans/..." --workflow plan_execution
scripts/acp/acpctl run-id complete --plan-path "docs/plans/..." --workflow plan_execution
scripts/acp/acpctl work-log-draft --page-id <PAGE_ID> --plan-path "docs/plans/..." --workflow plan_execution --append
scripts/acp/acpctl fix-request-sync sync --notion-page-id <PAGE_ID>
scripts/acp/acpctl runtime-status
scripts/acp/acpctl runtime-status --summary
scripts/acp/acpctl progress due --threshold-minutes 10
scripts/acp/acpctl progress mark-announced --run-id <RUN_ID>
scripts/acp/acpctl cleanup-orphans --dry-run
scripts/acp/acpctl notion-update create-subtask \
  --title "53-1. DBスキーマ・型定義" \
  --phase "Phase 4" \
  --category "本番化対応" \
  --parent-task "53. 認証基盤改修" \
  --parent-plan "docs/plans/2026-03-18_task53.md" \
  --plan-path "docs/plans/2026-03-18_task53-1_db-schema.md"

# `create-subtask` は `親番号-連番. タイトル` の1段番号のみ許可する。
# 例: `53-1. ...` はOK、`53-1-1. ...` は拒否される。
scripts/acp/acpctl notion-query page-summary --page-id <PAGE_ID>
scripts/acp/acpctl notion-query task-list --status "Plan未作成"
scripts/acp/acpctl notion-query task-counts --phase "Phase 2"
scripts/acp/acpctl env-status
scripts/acp/acpctl env-status --key NOTION_TOKEN --show-values
scripts/acp/acpctl company-audit help
scripts/acp/acpctl company-audit coverage --env-file tmp/task67-remote.env
scripts/acp/acpctl company-audit suite --env-file tmp/task67-remote.env
scripts/acp/acpctl test-env-runtime help
scripts/acp/acpctl test-env-runtime deploy src/components/public/ProjectListCard.tsx
scripts/acp/acpctl test-env-runtime deploy --allow-dirty src/components/public/ProjectListCard.tsx
scripts/acp/acpctl test-env-runtime deploy package.json package-lock.json --npm-install
scripts/acp/acpctl test-env-runtime verify --remote
```

`test-env-runtime deploy` は dirty worktree をデフォルト拒否する。緊急時だけ `--allow-dirty` を付け、生成される manifest JSON で反映ファイルと source commit を必ず残すこと。

## Plan Creation Standard

- `acpctl` 経由の Plan 作成は、必ず「そのまま実装に入れる粒度」まで落として作る。
- Plan は調査メモや論点列挙で終わらせず、少なくとも次を固定する。
  - 変更対象ファイル / モジュール
  - API / UI / state transition の契約
  - validation / error handling / rollback
  - focused test plan
- `未決事項` に残してよいのは本当に未確定な論点だけに限る。中心挙動が未決のまま `Plan作成済（codexレビュー済）` に上げるな。
- `plan_execution` 側で仕様再設計が必要になる Plan は不合格扱いとし、plan_creation run の中で詰め直す。

## Review Policy

- `codex-delegate` is advisory-first.
- `implementation` mode is for narrowly bounded follow-ups only, not the default path.
- Scope reviews to the current task's files. Avoid repo-wide reviews when a task-level file list is known.
- Keep verification explicit and minimal. Prefer focused tests or `type-check` over a full build unless the task truly needs it.
