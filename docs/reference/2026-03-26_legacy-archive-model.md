# Legacy Archive Model

## Goal

`43-7` introduces an archive layer that preserves non-ignored legacy Firestore records as decoded JSON without forcing them into current product tables.

The archive is designed for:

- later re-mapping
- audit / traceability
- media / URL follow-up in `43-8`
- reconciliation in `43-9`

## Tables

### `legacy_import_runs`

One row per archive import execution.

Important columns:

- `id`
- `source_label`
- `source_path`
- `include_root_kinds`
- `total_records`
- `summary`
- `started_at`
- `completed_at`

### `legacy_entities`

One row per decoded legacy Firestore record.

Important columns:

- `id`
  - deterministic from the full document path
- `classification`
  - `core_migration` or `archive_only`
- `root_kind`, `root_id`
  - first path segment pair
- `entity_kind`, `entity_id`
  - leaf path segment pair
- `path`
  - slash-joined full path
- `path_segments`
  - JSON array of `{ kind, id }`
- `depth`, `is_root`
- `payload`
  - decoded JSONB properties
- `current_entity_type`, `current_entity_id`
  - nullable traceability link to current normalized tables

## Preservation Scope

Archive includes:

- `users`
- `companies`
- `jobs`
- `collaborators`
- `projects`
- `changeLogs`
- `rooms`
- `broadcasts`
- `adminTemplates`
- `jobForms`
- `tags`
- `matchingLogs`
- `notifications`
- `topics`
- `promotions`

But `43-7` intentionally excludes `users` root documents and archives only the deferred descendants under `users/*`, mainly:

- `users/<id>/streams/*`
- `users/<id>/templates/*`

Reason:

- root `users` are still part of the unresolved core migration story
- they account for most of the export volume
- the archive layer is first used to preserve the data that is not already represented in current tables

Archive excludes:

- `logs`
- `searchLogs`
- `btnClicks`
- `urlClicks`
- `dailyAnalysis`
- `config`
- `tikTokProfile`

## Traceability Rules

Current links are attached where the target current entity is deterministic and known to exist.

### `companies`

- All rows under `companies/<legacyCompanyId>/...` attempt to link to
  - `stableId('cmp', 'legacy-company:<legacyCompanyId>')`
- Link is attached only when that current company id exists

### `collaborators`

- Rows under `collaborators/<legacyId>` attempt to link to
  - `stableId('prj', 'legacy-collaborators:<legacyId>')`
- Link is attached only when that current project id exists

### `projects`

- Rows under `projects/<legacyId>` attempt to link to
  - `stableId('prj', 'legacy-projects:<legacyId>')`
- Link is attached only when that current project id exists

### `users`, `jobs`, archive-only kinds

- No current link in `43-7`
- They remain preserved as raw archive only

## Import Flow

1. [export_archive_entities.py](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/export_archive_entities.py)
   - raw shard -> NDJSON
2. [import_legacy_archive.mjs](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/import_legacy_archive.mjs)
   - NDJSON -> `legacy_import_runs`, `legacy_entities`

## Idempotency

- `legacy_entities.id` is deterministic from full path
- importer uses `upsert`
- reruns update the same rows instead of duplicating them

## Follow-up

- `43-8`: media/URL extraction from archived payloads
- `43-9`: source count vs archive count reconciliation
