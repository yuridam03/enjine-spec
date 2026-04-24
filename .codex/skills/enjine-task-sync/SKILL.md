---
name: enjine-task-sync
description: Use for enjine_app ACP tasks that must update Notion task rows and send standardized Discord webhook notifications to gin. Enforces fixed notification tone, no ウォッカ wording, intermediate notifications without gin mention, and completion notifications with a fixed wait-for-next-task line.
---

# Enjine Task Sync

Use this skill when an `enjine_app` ACP task needs to update Notion and/or notify `gin`.

Assumptions:
- CWD is `/Users/uenoyama/claude_projects/enjine_app`
- Discord notifications are sent directly with `curl`
- Notion updates use `scripts/acp/acpctl notion-update ...`
- Each plan run should first obtain a stable `run_id` with `scripts/acp/acpctl run-id start --plan-path <PLAN_PATH> --workflow <WORKFLOW>`

## Notification Rules

- Intermediate progress notifications must not mention `gin`
- Completion notifications must start with `"<@1481222096410513408> の兄貴、"`
- Completion notifications must end with `" 次のタスクも待ってますぜ。"`
- Do not use `ウォッカ` in webhook bodies
- Write facts only
- Do not include next-task decisions or approval prompts beyond the fixed completion wait line
- All webhook bodies must append ` run_id=<RUN_ID>`
- Use `plan_done` only when the ACP created a new plan in this run
- If the ACP only re-reviewed an existing plan, fixed an existing plan in place, or synchronized Notion for an existing plan, use `plan_sync_done`

## Standard Notifications

Use these exact shapes and only substitute the placeholders.

Investigation done:

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"<@1481222096410513408> の兄貴、調査が終わったっす。結果を確認してくだせえ。 次のタスクも待ってますぜ。 run_id=<RUN_ID>"}'
```

Bug cause found:

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"<@1481222096410513408> の兄貴、原因は突き止めたっす。確認を頼みやす。 次のタスクも待ってますぜ。 run_id=<RUN_ID>"}'
```

Plan saved:

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"Plan草案を作って保存したっす。レビューに回してやす。 <PLAN_PATH> run_id=<RUN_ID>"}'
```

Plan done:

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"<@1481222096410513408> の兄貴、Plan作成と更新は片付いたっす。確認を頼みやす。 <PLAN_PATH> 次のタスクも待ってますぜ。 run_id=<RUN_ID>"}'
```

Plan sync done:

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"<@1481222096410513408> の兄貴、既存Planの見直しと更新は片付いたっす。確認を頼みやす。 <PLAN_PATH> 次のタスクも待ってますぜ。 run_id=<RUN_ID>"}'
```

Implementation started:

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"実装を始めやす。Plan確認は済んでるっす。 <PLAN_PATH> run_id=<RUN_ID>"}'
```

Test and implementation done:

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"テストと実装は片付いたっす。これからセルフレビューに入るっす。 <PLAN_PATH> run_id=<RUN_ID>"}'
```

Review done:

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"codexレビューは終わったっす。 <PLAN_PATH> run_id=<RUN_ID>"}'
```

Implementation done:

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"<@1481222096410513408> の兄貴、<SUMMARY> <PLAN_PATH> 次のタスクも待ってますぜ。 run_id=<RUN_ID>"}'
```

## Notion Update Commands

Update:

```bash
scripts/acp/acpctl notion-update update --page-id <PAGE_ID> --status "<STATUS>" --plan-path "<PLAN_PATH>"
```

Archive:

```bash
scripts/acp/acpctl notion-update archive --page-id <PAGE_ID>
```

Create split subtask:

```bash
scripts/acp/acpctl notion-update create-subtask --title "<TITLE>" --phase "<PHASE>" --category "<CATEGORY>" --parent-task "<PARENT_TASK>" --parent-plan "<PARENT_PLAN>" --plan-path "<PLAN_PATH>"
```

## plan_execution Completion Sequence

For `plan_execution`, finish in this order after commit/push succeeds:

1. Mark the run complete:

```bash
scripts/acp/acpctl run-id complete --plan-path "<PLAN_PATH>" --workflow plan_execution
```

2. Auto-append a 作業ログ row derived from the completed run, the Notion page, and the commits in the run window:

```bash
scripts/acp/acpctl work-log-draft --page-id <PAGE_ID> --plan-path "<PLAN_PATH>" --workflow plan_execution --append
```

3. Only after the work-log append succeeds, update Notion to `実装済` and send the standard `implementation_done` notification.

If the work-log append fails, do not claim completion. Report the failure instead.
```
