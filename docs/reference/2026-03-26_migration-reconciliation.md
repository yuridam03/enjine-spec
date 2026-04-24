# Migration Reconciliation

## Goal

`43-9` formalizes the migration state after `43-5` through `43-8` by checking:

- source inventory counts
- current normalized table counts
- archive preservation counts
- media decision counts
- representative public route reachability

## Expected Use

This report is the cutover-facing snapshot for deciding whether the current migration state is:

- acceptable as-is for test / staging verification
- acceptable with documented deferred gaps
- blocked by a mismatch that needs correction before production use

## 43-9 Result

Reconciliation was generated from:

- `43-5` source kind inventory
- `43-6` current core migration state
- `43-7` archive import run `legacy-archive-20260326033154`
- `43-8` media decision summary

### Source vs current / archive

- source root `companies`: `3699`
- current imported linked `companies`: `1714`
- current total `companies`: `1716`

- source root `projects`: `1253`
- source root `collaborators`: `2143`
- current imported linked `projects`: `701`
- current total `projects`: `875`

- source root `users`: `798`
- current placeholder imported `users`: `1714`
- current total `users`: `1717`

- archive `legacy_entities`: `127179`
- archive decoded total before dedupe: `127204`
- archive duplicate paths skipped: `25`

### Media

- extracted refs: `2783`
- unique URLs: `1919`
- `keep`: `2177`
- `copy`: `558`
- `missing`: `48`

### Public route spot checks

Verified `200`:

- `/companies`
- `/projects`
- representative imported company detail routes
- representative published imported project detail routes

### Accepted Differences

- current `companies/users/projects` totals include prior test / seed rows in addition to legacy-imported rows
- legacy `jobs` are still archive-only and are not yet migrated into current `job_postings`
- legacy root `users` are still deferred from current auth schema migration
- legacy GCS media remains reachable and is intentionally kept as copy candidates, not yet moved into owned storage

## Verdict

The migration state is acceptable for test-environment verification with documented deferred gaps.

It is **not yet a final production-cutover state** because:

- `jobs -> job_postings` is still pending
- root-user normalization is still pending
- legacy media binaries are not yet copied into owned storage
