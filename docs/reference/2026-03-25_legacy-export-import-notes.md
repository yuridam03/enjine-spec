# Legacy Export Import Notes

## Source

- raw export directory:
  - `/Users/uenoyama/Downloads/2026-03-12T08:26:40_91196`
- metadata file:
  - `/Users/uenoyama/Downloads/2026-03-12T08:26:40_91196/2026-03-12T08:26:40_91196.overall_export_metadata`
- zip archive:
  - `/Users/uenoyama/Downloads/2026-03-12T08_26_40_91196.zip`

The export uses the Datastore/Firestore export layout:

- `all_namespaces/all_kinds/output-*`
- `all_namespaces/all_kinds/all_namespaces_all_kinds.export_metadata`
- `*.overall_export_metadata`

`strings` on shards shows legacy identifiers such as:

- `engin-prod`
- `broadcasts`
- `broadcastTargets`
- `userId`
- `companyId`

## Local validation done

- `gcloud beta emulators firestore start --import-data=<overall_export_metadata>` accepts the export path.
- Local Java runtime was required. Homebrew `openjdk@21` was installed and works with:
  - `JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home`
- Repro command is wrapped by:
  - `scripts/legacy/start-export-emulator.sh`
- Raw shard inspection is wrapped by:
  - `scripts/legacy/inspect_export_records.py`

## Important caveat

Starting the emulator is not the same as finishing extraction.

- `firestore-native` mode starts
- `datastore-mode` also starts
- first read attempts against the imported dataset timed out, so the extraction layer still needs one more step of validation

Treat the emulator path as a fallback only. The actual import path was switched to direct shard parsing with `blackboxprotobuf`.

## Actual root-kind mapping used

Full inventory was later fixed in:

- [2026-03-26_legacy-kind-inventory.md](/Users/uenoyama/claude_projects/enjine_app/docs/reference/2026-03-26_legacy-kind-inventory.md)
- [2026-03-26_core-migration-mapping.md](/Users/uenoyama/claude_projects/enjine_app/docs/reference/2026-03-26_core-migration-mapping.md)
- [2026-03-26_legacy-archive-model.md](/Users/uenoyama/claude_projects/enjine_app/docs/reference/2026-03-26_legacy-archive-model.md)

That inventory confirms:

- total root records: `1,105,311`
- root kinds: `22`

Target root kinds were confirmed by shard inspection:

- `output-273` -> `collaborators`
- `output-274` to `output-277` -> `companies`
- `output-995` to `output-1009` -> `users`

For this import, the practical mapping was:

- legacy `companies` -> current `companies`
- legacy `companies.representative*` -> synthetic current `users` (`role=admin`)
- legacy `collaborators` -> current `projects`

`43-6` later extended the core import boundary to:

- legacy `collaborators` -> current `projects`
- legacy `projects` -> current `projects`
- duplicate signatures resolved by preferring `collaborators`

Legacy `users` root docs did not map cleanly to the current auth/user model. Many rows were message-oriented stubs (`lineMessages`, `isMine`, `isSystem`) rather than a usable profile row, so the import did not trust them as canonical current users.

## Legacy -> current schema focus

First-pass import target should stay limited to:

- `companies`
- `users`
- `projects`

Do not start with:

- `broadcasts`
- `broadcastTargets`
- notification history
- chat history

Those are either legacy-only or require more relationship cleanup.

## Field-shape gap summary

### Legacy `CompanyProfile` / `CompanyInfo`

Legacy has richer marketing/profile fields such as:

- representative name
- email
- website / social URLs
- construction/building/prefecture arrays
- cover/icon URLs

Current `companies` needs only a narrower subset:

- `name`
- `address`
- `contact_info`
- `construction_license_number`
- `strengths`
- `specialties`
- `logo_url`
- `photo_urls`

### Current `users` import strategy

Instead of trusting legacy `users` root documents as-is, the import generated one placeholder admin user per imported company:

- `company_id` -> imported company
- `display_name` -> representative name if available, otherwise `<company> 担当`
- `line_user_id` -> stable synthetic legacy marker to satisfy older remote schema constraints
- `email` / `phone_number` -> left null on purpose to avoid uniqueness collisions in the test environment
- `role` -> `admin`

### Legacy `Project`

Legacy has:

- structured construction / skill / prefecture arrays
- people range
- available period
- recruitment limit date
- files
- recommendation counters

Current `projects` needs only:

- `company_id`
- `created_by_user_id`
- `title`
- `description`
- `required_job_categories`
- `required_headcount`
- `location`
- `start_date`
- `end_date`
- `compensation`
- `required_qualifications`
- `required_experience_years`
- `status`

## Import scripts added

- `scripts/legacy/export_target_entities.py`
  - extracts root entities from shard subsets into JSON
- `scripts/legacy/import_legacy_export.mjs`
  - transforms extracted JSON into current Supabase payloads
  - supports dry-run summary and idempotent `upsert`

## Dry-run summary

From the selected shard subset:

- source `companies`: `3699`
- source `users`: `798`
- source `collaborators`: `1042`

After transform:

- imported `companies`: `1714`
- imported `users`: `1714`
- imported `projects`: `173`

Skipped:

- companies without usable `name`: `1985`
- collaborators whose company was not imported: `854`
- deleted collaborators: `12`
- collaborators missing `title` or `content`: `3`

Project status mapping result:

- `publish` / `updated_publish` -> `published`: `41`
- `pause` -> `closed`: `119`
- `draft` -> `draft`: `13`

## Test environment result

The import was applied to `enjine-test` via service-role upsert.

Confirmed counts after apply:

- `companies`: `1715`
- `users`: `1715`
- `projects`: `173`

The extra `1` company/user pair is from prior manual test records already present in the environment.

## 43-6 hardening result

`43-6` formalized the current-core mapping and expanded the imported project set:

- source `projects`: `1253`
- transformed `projects`: `701`
- duplicate project signatures skipped: `16`
- final project status mix:
  - `published`: `79`
  - `closed`: `556`
  - `draft`: `66`

Validation was added in:

- [validate_core_migration.mjs](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/validate_core_migration.mjs)

Confirmed after apply on both local and `enjine-test`:

- expected `companies/users/projects` counts match fetched rows exactly
- placeholder user ids are deterministic and unique
- a published imported project detail route returns `200`

Legacy `jobs` remain deferred from `43-6` and are not yet imported into `job_postings`.

## 43-7 archive result

`43-7` adds a separate preservation layer instead of forcing every legacy kind into current product tables.

Added:

- `supabase/migrations/20260326110000_create_legacy_archive_tables.sql`
- [export_archive_entities.py](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/export_archive_entities.py)
- [import_legacy_archive.mjs](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/import_legacy_archive.mjs)

Archive scope is every non-ignore root kind from `43-5`:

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

`users` root docs are intentionally deferred. `43-7` archives the descendant records that live under `users/*`, mainly `streams/*` and `templates/*`, while leaving root-user normalization to later migration work.

Final archive extraction summary:

- total decoded records: `127204`
- unique archive rows after dedupe: `127179`
- duplicate rows skipped: `25`
- root records: `13027`
- descendant records: `114152`
- classification:
  - `core_migration`: `122980`
  - `archive_only`: `4199`

Traceability links attached during archive import:

- linked to current `company`: `1714`
- linked to current `project`: `701`

Confirmed on `enjine-test` after apply:

- `legacy_entities`: `127179`
- latest `legacy_import_runs.total_records`: `127204`
- latest `legacy_import_runs.completed_at` is non-null

Latest successful archive run:

- `id`: `legacy-archive-20260326033154`
- `source_label`: `legacy-firestore-export`
- `jobs`
- `collaborators`
- `projects`
- archive-only kinds such as `broadcasts`, `rooms`, `changeLogs`, `notifications`

Each archived row preserves:

- full path metadata
- decoded JSON payload
- root/leaf kind identity
- optional current-entity link for imported `companies` and `projects`

## 43-8 media / URL result

`43-8` ran URL extraction and reachability classification on top of `legacy_entities`.

Added:

- [2026-03-26_media-url-migration.md](/Users/uenoyama/claude_projects/enjine_app/docs/reference/2026-03-26_media-url-migration.md)
- `scripts/legacy/media_url_inventory.mjs`
- `scripts/legacy/probe_media_refs.mjs`
- `scripts/legacy/apply_company_media_manifest.mjs`

Confirmed on `enjine-test`:

- scanned archive rows: `127179`
- extracted refs: `2783`
- unique URLs: `1919`
- probe result:
  - `keep`: `2177`
  - `copy`: `558`
  - `missing`: `48`

The dominant host is legacy GCS:

- `storage.googleapis.com`: `2372`

Company media-specific result:

- `company_logo:copy`: `493`
- `company_photo:copy`: `65`
- current company table updates required after manifest diff: `0`

So `43-8` does not rewrite `companies.logo_url` / `photo_urls` in test env. It establishes that the imported company media is already internally consistent, while reachable legacy GCS assets remain explicit copy candidates for a later owned-storage migration.

## 43-9 reconciliation result

`43-9` formalized the migration state into a reproducible report.

Added:

- [2026-03-26_migration-reconciliation.md](/Users/uenoyama/claude_projects/enjine_app/docs/reference/2026-03-26_migration-reconciliation.md)
- `scripts/legacy/reconcile_migration_state.mjs`

Confirmed in the latest reconciliation report:

- current imported linked `companies`: `1714`
- current imported linked `projects`: `701`
- archive `legacy_entities`: `127179`
- media refs:
  - `keep`: `2177`
  - `copy`: `558`
  - `missing`: `48`
- representative imported company/project routes return `200`

Documented accepted differences:

- current totals include pre-existing test/seed rows
- `jobs -> job_postings` is still deferred
- root `users` normalization is still deferred
- legacy GCS media is still reachable but not yet copied into owned storage
