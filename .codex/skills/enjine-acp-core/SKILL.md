---
name: enjine-acp-core
description: Use for ACP tasks in enjine_app that need the shared non-interactive workflow for investigation, bug triage, plan creation, or plan execution. Handles plan-reading discipline, output compression, plan splitting rules, and TDD-first execution.
---

# Enjine ACP Core

Use this skill when working on `enjine_app` ACP tasks from `gin`.

Assumptions:
- CWD is `/Users/uenoyama/claude_projects/enjine_app`
- The run is non-interactive
- Final output should be short and parent-oriented

## Common Rules

- Do not ask the user for confirmation mid-run. If something is ambiguous, choose the most conservative assumption, continue, and record the unresolved point at the end.
- Do not read all of `docs/plans/` into context. Read only directly relevant plans.
- If plan discovery is noisy, you may use `python3 scripts/acp/find_relevant_plans.py --task-text "<task>"`, but it is optional.
- Keep progress narration minimal. Final reply should fit in 3 lines.
- For investigation tasks, report `結論 / 根拠 / 未解決事項`.
- For implementation tasks, report `完了内容 / 検証結果 / 残課題`.

## Workflow: investigation

Use when the task is research only.

- Read only what is needed.
- Do not modify code.
- Summarize the answer with concrete file references or behavior references.

## Workflow: bug_triage

Use when the task is to identify the cause and propose a fix.

- Reproduce only as far as needed.
- Separate confirmed facts from inference.
- Do not apply the fix unless the task explicitly says to implement.

## Workflow: plan_creation

Use when the task is to create or update a plan file.

- Do not implement the feature.
- Create the plan under `docs/plans/YYYY-MM-DD_<slug>.md`.
- Treat the output as implementation-ready, not a brainstorming memo.
- A valid plan must be detailed enough that a separate `plan_execution` run can start coding immediately without re-deciding core behavior.
- Concretely, lock down:
  - target files or modules
  - API / UI / state-transition contracts when relevant
  - validation and error-handling expectations
  - rollback / non-goals / out-of-scope paths
  - focused verification steps
- If a key behavior is still undecided, leave it in `未決事項` and do not describe the plan as implementation-ready until that point is resolved.
- Use this structure:

```md
### {タスク名}
- **背景/目的**:
- **非ゴール**:
- **関連する過去plan**:
- **前提条件・制約**:
- **設計方針**:
- **影響範囲**:
- **実装ステップ**:
- **リスクとロールバック**:
- **テスト計画**:
- **未決事項**:
```

- If the plan expands to 7 or more implementation steps, or is likely to touch 7 or more files, split it into sub-plans.
- For split plans:
  - Replace the parent implementation steps with a subtask table
  - Keep each sub-plan to 6 steps or fewer
  - Make each sub-plan self-contained
  - Use flat subtask numbering only: `親番号-連番` (for example `55-1`, `55-2`, `55-3`)
  - Never create nested numbering such as `55-3-1`
  - Re-check existing sibling subtasks in Notion before assigning the next number

## Workflow: plan_execution

Use when the task is to implement an already approved plan.

- Follow TDD: write or extend tests before the implementation when feasible.
- Stay inside the plan scope unless a narrow corrective change is required to make the plan work.
- Run the relevant verification before and after review-driven fixes.
- If the task changes UI, capture screenshots only after the implementation is stable.

## Plan Reading Discipline

- Start from the target plan, not the whole directory.
- Follow explicit `docs/plans/...` references in that plan when they are relevant.
- Read requirements/design docs only if the task genuinely depends on them.
