---
name: enjine-codex-review
description: Use for enjine_app ACP review phases that should run codex-delegate through scripts/acp/run_codex_review.sh. Supports plan-reviewer, code-reviewer, and security roles, in advisory or implementation mode.
---

# Enjine Codex Review

Use this skill when an ACP task in `enjine_app` reaches a review phase.

Assumption:
- CWD is `/Users/uenoyama/claude_projects/enjine_app`

## Review Entry Point

Run:

```bash
scripts/acp/run_codex_review.sh <plan-reviewer|code-reviewer|security> [advisory|implementation] [--check "<cmd>"]... [-- <file>...]
```

Modes:
- `advisory`: findings only
- `implementation`: review, fix directly, rerun relevant checks

Default policy:
- Start with `advisory`
- Always pass explicit target files after `--`
- Allow only minimal verification commands via `--check`
- Do not let the delegate infer scope from the whole repo unless no narrower scope exists

## When To Use Each Role

- `plan-reviewer`
  - After a plan file is saved
  - Default to `advisory` scoped to the saved plan file
  - Use `implementation` only when the follow-up edit stays inside that plan file
- `code-reviewer`
  - After self-review and before commit/push
  - Default to `advisory` scoped to the task's changed files
  - Use `implementation` only for bounded fixes, roughly `<= 3` files or a single focused config/test follow-up
- `security`
  - Run when the task touches auth, permissions, secrets, webhooks, storage, PDFs, payments, external APIs, file access, or other exposed boundaries
  - Default to `advisory`
  - Use `implementation` only when the fixes are clear, limited, and still inside the provided target files

## Scope Discipline

- Give the delegate a concrete file list after `--`
- Let it open only the minimum directly-related callers, tests, or config from there
- Do not ask for repo-wide reviews when a task-level file list is available
- Do not let it pick broad verification on its own; enumerate allowed checks with `--check`

## Required Follow-Through

- After an implementation-mode review, rerun the relevant tests or checks.
- After an advisory review, apply the fixes in the main task flow and rerun the listed checks there.
- Do not stop at “issues found” if the task explicitly expects review-driven fixes.
- Keep the final report short and include:
  - what was fixed
  - what was verified
  - what still remains
