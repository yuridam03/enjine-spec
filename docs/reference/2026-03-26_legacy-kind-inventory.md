# Legacy Kind Inventory

## Summary

- Source export: `/Users/uenoyama/Downloads/2026-03-12T08:26:40_91196`
- Inventory script: [inventory_export_kinds.py](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/inventory_export_kinds.py)
- Raw output JSON: `/Users/uenoyama/claude_projects/enjine_app/tmp/legacy-export/kind_inventory.json`
- Snapshot date: `2026-03-26`
- Total root records scanned: `1,105,311`
- Distinct root kinds: `22`

This inventory is the source of truth for `43-6` through `43-9`.

## Classification Rules

- `core migration`
  - Current `enjine_app` product value is high.
  - Data should eventually land in current normalized tables.
- `archive only`
  - Historical or operationally useful, but not required for current UI/domain tables.
  - Preserve as `legacy_*` / `jsonb` style archive.
- `ignore`
  - Environment-specific, derived, campaign/analytics-only, or low-value enough that archive is unnecessary.

## Inventory Table

| kind | count | classification | current target / note |
| --- | ---: | --- | --- |
| `users` | 588,257 | `core migration` | Mixed root. Current auth `users` cannot be copied as-is. `users` leaf docs need split handling; `streams/templates` should be archived. |
| `logs` | 473,712 | `ignore` | Massive operational log stream. Not required for current product behavior. |
| `searchLogs` | 27,426 | `ignore` | Search analytics only. Not needed for product migration. |
| `companies` | 3,702 | `core migration` | Primary source for current `companies`. Subcollections `portfolios` / `reports` belong to later media/archive handling. |
| `jobs` | 2,374 | `core migration` | Candidate source for current `job_postings`, but root sample fields were empty. Requires deeper extraction in `43-6` / `43-8`. |
| `collaborators` | 2,143 | `core migration` | Best current candidate for `projects` / opportunity postings. Already used in `43-4` first-pass import. |
| `changeLogs` | 1,945 | `archive only` | Admin/ops audit trail. Preserve historically, but do not normalize into current core tables. |
| `projects` | 1,253 | `core migration` | Separate from `collaborators`; likely another opportunity/project entity. Needs side-by-side comparison with `collaborators`. |
| `dailyAnalysis` | 980 | `ignore` | Derived daily aggregates. Recomputable, not worth archive priority. |
| `rooms` | 940 | `archive only` | Legacy room/chat container. Current chat schema is different; preserve only. |
| `broadcasts` | 928 | `archive only` | Legacy bulk messaging domain. Includes `broadcastTargets` subrecords under same root kind. |
| `btnClicks` | 662 | `ignore` | Click analytics only. |
| `urlClicks` | 450 | `ignore` | Click analytics only; includes `aggregates` child records. |
| `adminTemplates` | 252 | `archive only` | Operational template/config content for legacy admin tooling. |
| `tikTokProfile` | 125 | `ignore` | Marketing/lead artifact, not part of current `enjine_app` domain. |
| `jobForms` | 50 | `archive only` | Inquiry/form submission style data. Preserve if needed for audit, not core current schema. |
| `tags` | 42 | `archive only` | Small taxonomy set. Could be revived later, but not first-class current table now. |
| `matchingLogs` | 32 | `archive only` | Historical matching-introduction records. |
| `notifications` | 26 | `archive only` | Tiny historical notification set. Preserve, but current notifications should remain current-schema-native. |
| `topics` | 8 | `archive only` | Content/banner-like data (`imgURL`, `linkURL`). Review in media migration. |
| `config` | 3 | `ignore` | Environment/config counters (`token`, `useApiCount`). Do not migrate to app DB. |
| `promotions` | 1 | `archive only` | One-off campaign object. Preserve if needed, not a normalized app domain. |

## High-Risk / High-Value Kinds

### `companies`

- Count: `3,702`
- Path depth: `3699` root docs + `3` child records
- Child leaf kinds:
  - `portfolios`: `2`
  - `reports`: `1`
- Representative fields:
  - `address`
  - `description`
  - `email`
  - `hpURL`
  - `iconURL`
  - `facebookURL`
  - `googleOauthToken`
  - `representativeName` family
- Decision:
  - Normalize into current `companies`
  - Defer `portfolios` / `reports` to `43-8` media migration or `43-7` archive

### `collaborators`

- Count: `2,143`
- Path depth: root only
- Representative fields:
  - `companyId`
  - `content`
  - `constructionType`
  - `prefecture`
  - `recruitmentType`
  - `status`
  - `title`
- Decision:
  - Treat as a primary source for current `projects`
  - This is the entity already used by `43-4`

### `projects`

- Count: `1,253`
- Path depth: root only
- Representative fields:
  - `companyId`
  - `content`
  - `files`
  - `peopleNum`
  - `recruitmentLimitDate`
  - `status`
  - `title`
- Decision:
  - Keep as `core migration`
  - Must be compared with `collaborators` in `43-6` before deciding whether:
    - they are duplicate domains
    - `projects` should map to current `projects`
    - `collaborators` should map elsewhere

### `jobs`

- Count: `2,374`
- Path depth: root only
- Representative sample fields: none captured at the root level
- Decision:
  - Keep as `core migration`
  - Requires deeper inspection because it is the strongest candidate for current `job_postings`
  - Likely needs special-case extraction rather than the generic root-property path

### `users`

- Count: `588,257`
- Path depth:
  - `474,749` root-level `users`
  - `112,586` `streams`
  - `922` `templates`
- Representative fields:
  - `userId`
  - `lineMessages`
  - `isMine`
  - `isSystem`
- Decision:
  - Do **not** bulk-copy into current `users`
  - Split handling:
    - profile-like user rows: later targeted migration candidate
    - `streams` / `templates`: archive only
  - This validates the `43-4` choice to generate placeholder current users from company data

## Archive Candidates

These should be preserved in `43-7`, not normalized first:

- `rooms`
- `broadcasts`
- `changeLogs`
- `matchingLogs`
- `adminTemplates`
- `jobForms`
- `notifications`
- `topics`
- `promotions`
- `tags`

## Ignore Candidates

These should not block product migration and can be left out of the first archive pass if needed:

- `logs`
- `searchLogs`
- `btnClicks`
- `urlClicks`
- `dailyAnalysis`
- `config`
- `tikTokProfile`

## Implications For Follow-Up Tasks

### `43-6. core migration 拡張`

Must resolve:

- `collaborators` vs `projects` domain boundary
- `jobs` -> `job_postings` extraction path
- `users` split strategy

### `43-7. legacy archive table 作成 + 全件保全`

Must include at least:

- `rooms`
- `broadcasts`
- `changeLogs`
- `matchingLogs`
- `notifications`
- `adminTemplates`
- `jobForms`
- `topics`
- `promotions`

### `43-8. media / URL migration`

Must inspect:

- `companies.iconURL`
- `companies.hpURL`
- `projects.files`
- `topics.imgURL`
- banner/content URLs and portfolio/report children

### `43-9. 差分検証と照合作業`

Must reconcile:

- source `companies` vs imported current `companies`
- source `collaborators/projects/jobs` vs current `projects/job_postings`
- source root counts vs archived `legacy_*` counts
