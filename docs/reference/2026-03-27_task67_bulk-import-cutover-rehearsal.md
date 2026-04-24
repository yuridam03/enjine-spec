# Task 67 Bulk Import Cutover Rehearsal

## Summary
- Task: `67. Firestore→Supabase一撃インポーター完全版`
- Plan: [2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md)
- Final artifact: `tmp/task67-bulk-import-cutover-remote-rerun6/bulk-import-cutover-report.json`
- Final rehearsal status: `ok`

## Source / Transform
- source root `companies`: `3699`
- source root `users`: `21349`
- source root `collaborators`: `2143`
- source root `projects`: `1253`
- source root `jobs`: `2374`
- transformed current `companies`: `1714`
- transformed current placeholder `users`: `1714`
- transformed current `projects`: `870`
- imported current `job_postings`: `441`
- imported published `job_postings`: `262`

## Archive / Media
- archive `legacy_entities`: `127179`
- latest archive run: `legacy-archive-20260327005007`
- archive linked `company`: `1714`
- archive linked `project`: `873`
- archive linked `job_posting`: `441`
- media manifest rows: `558`
- media copied: `545`
- media rescued: `11`
- remaining historical media exceptions: `2`

## Validation
- contamination scan:
  - `companies`: `0`
  - `projects`: `0`
  - `job_postings`: `0`
  - `users`: `0`
- representative route checks:
  - `/companies`: `200`
  - `/projects`: `200`
  - `/feed/stanby.xml`: `200`
  - `/feed/kyujinbox.xml`: `200`
  - sampled imported company detail routes: `200`
  - sampled imported project detail routes: `200`

## Residual Issues
- `legacy_jobs_skipped`
  - unresolved company linkage: `896`
  - missing title: `4`
- `legacy_media_exceptions`
  - non-image historical exceptions: `2`

## Notes
- `tmp/legacy-export-full` was missing `projects.json`; task67 final rerun added the full `projects` source from `tmp/legacy-export-subset/projects.json`.
- `projects.compensation` still had encoded long-hex contamination during the first rehearsal pass; importer sanitization was extended to drop encoded values from project compensation source fields, then core import was re-applied before the final rerun.
- Final clean rehearsal output is under:
  - `tmp/task67-bulk-import-cutover-remote-rerun6/`
