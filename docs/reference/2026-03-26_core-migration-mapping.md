# Core Migration Mapping Rules

## Scope

`43-6` fixes the import contract for the current production-facing core only:

- `companies`
- placeholder `users`
- `projects`

The following remain intentionally out of scope in this step:

- legacy auth users as current auth principals
- `jobs` -> `job_postings`
- media binary migration
- chat / notification history

## Source Inputs

- `companies.json`
- `users.json`
- `collaborators.json`
- optional `projects.json`
- optional `jobs.json`

The current importer treats `jobs.json` as informational only and reports it in the dry-run summary, but does not apply it to `job_postings`.

## Company Mapping

Source: legacy `companies`

Target: current `companies`

### Required source fields

- `name`

Rows without `name` are skipped as `missing_name`.

### Field rules

| current field | source rule |
| --- | --- |
| `id` | `stableId('cmp', 'legacy-company:<legacyId>')` |
| `name` | `properties.name` |
| `address` | `prefectures + address`, fallback `住所未設定` |
| `contact_info` | join `phoneNumber`, `email`, representative name |
| `construction_license_number` | `constructionLicenseNumber` |
| `strengths` | `oneServiceIntroduction` else `description` |
| `specialties` | unique union of `constructionType`, `constructionWorkDistinction`, `mainConstruction` |
| `logo_url` | `iconURL` |
| `photo_urls` | `coverURL` only |
| `status` | fixed `active` |
| `identity_verification_status` | `verified` if `isIdentification`, else `none` |
| `receiving_interest` | fixed `if_timing` |
| `anti_social_check_status` | fixed `none` |
| `referral_code` | `legacy-<sha1(legacyId)[0:12]>` |
| `created_at` | `createdAt`, fallback `infoCreatedAt` |
| `updated_at` | `updatedAt`, fallback `lastLoginAt`, `createdAt`, `infoCreatedAt` |

### Known issue repair

- `constructionWorkDistinction` occasionally contains encoded legacy garbage instead of a human-readable category label.
- The core migration runner now detects this as `encoded_company_specialties`, drops the contaminated source value, reruns transform, and aborts only if encoded fragments still survive after repair.
- project-like source rows also carry the same encoded garbage in category / qualification fields.
- The core migration runner detects this as `encoded_project_categories`, sanitizes the contaminated source arrays before transform, and aborts apply if transformed `required_job_categories` / `required_qualifications` still contain encoded fragments.

## Placeholder User Mapping

Source: imported company representative metadata only

Target: current `users`

### Rationale

Legacy `users` root docs are not safe to promote into current auth users:

- mixed with non-profile records
- current auth now uses `user_auth_providers`
- email / phone collisions would be destructive

Therefore `43-6` keeps the current strategy:

- one placeholder admin user per imported company
- no auth provider import
- no legacy email / phone claim

### Field rules

| current field | source rule |
| --- | --- |
| `id` | `stableId('usr', 'legacy-company-admin:<representativeUserId or companyId>')` |
| `company_id` | imported company id |
| `display_name` | representative last/first name, else `<company> 担当` |
| `line_user_id` | synthetic `legacy_<sha1(adminSource)[0:24]>` |
| `email` | fixed `null` |
| `phone_number` | fixed `null` |
| `phone_verified` | fixed `false` |
| `role` | fixed `admin` |
| `avatar_url` | `iconURL` |

## Project Mapping

Source:

- legacy `collaborators`
- optional legacy `projects`

Target: current `projects`

### Boundary rule

`43-6` treats both legacy kinds as project-like opportunity records and maps both into current `projects`.

Priority order:

1. `collaborators`
2. `projects`

If both produce the same normalized project signature, the `collaborators` row wins and the later row is skipped as `duplicate_signature`.

Normalized signature:

- imported `company_id`
- normalized `title`
- normalized `description`
- normalized `location`

### Required source fields

- resolvable `companyId`
- non-empty `title`
- non-empty `content`
- `status != deleted`

### Field rules

| current field | source rule |
| --- | --- |
| `id` | `stableId('prj', 'legacy-<sourceKind>:<legacyId>')` |
| `company_id` | imported company id resolved from legacy `companyId` |
| `created_by_user_id` | imported placeholder admin user for the company |
| `title` | cleaned `title` |
| `description` | cleaned `content` |
| `required_job_categories` | union of `constructionType`, `buildingTypeParent`, `buildingTypeChild`, `constructionWorkDistinction`, `recruitmentType` |
| `required_headcount` | `peopleNum`, else `requiredHeadcount`, else `1` |
| `location` | `prefecture/prefectures + address`, fallback `住所未設定` |
| `start_date` | `publishedAt`, else `publishUpdatedAt`, else `createdAt` |
| `end_date` | `recruitmentLimitDate`, but never earlier than `start_date` |
| `compensation` | `paymentSchedule`, else `totalPrice`, else `compensation`, else `budget`, else `salary`, else `companyInfo`, else `要相談` |
| `required_qualifications` | `applicationConditions`, `requiredQualifications`, `qualifications` |
| `required_experience_years` | first positive integer parsed from `recommendedElevation`, else `null` |
| `status` | see mapping table below |
| `created_at` | `createdAt` or `publishedAt` |
| `updated_at` | `updatedAt`, else `publishUpdatedAt`, else `publishedAt`, else `createdAt` |

### Status mapping

| legacy | current |
| --- | --- |
| `publish` | `published` |
| `updated_publish` | `published` |
| `published` | `published` |
| `open` | `published` |
| `pause` | `closed` |
| `closed` | `closed` |
| `close` | `closed` |
| `ended` | `closed` |
| `finish` | `closed` |
| `expired` | `closed` |
| `under_review` / `review` / `waiting_review` / `checking` | `under_review` |
| `draft` / `private` / unknown | `draft` |

## Duplicate / Collision Rules

### Email / phone / provider

`43-6` does not import legacy user email, phone, or auth providers into current `users` / `user_auth_providers`.

This avoids:

- `users.phone_number` collisions
- future auth provider conflicts
- accidentally hijacking real current-auth identities

### Project duplicates

If two source rows collapse to the same normalized signature:

- prefer the earlier source kind in import order
- skip the later row with `duplicate_signature`

## Validation Rules

`43-6` adds a validator that checks:

- deterministic ID uniqueness for imported `companies/users/projects`
- placeholder user shape stability
- project category / qualification coverage counts
- DB fetch counts for imported ids when Supabase env is provided

Validator:

- [validate_core_migration.mjs](/Users/uenoyama/claude_projects/enjine_app/scripts/legacy/validate_core_migration.mjs)

## Explicit Deferral

The following are not closed by `43-6`:

- `jobs` -> `job_postings`
- auth identity linking for legacy users
- media / file migration
- archive-only entity preservation

Those belong to:

- `43-7`
- `43-8`
- `43-9`
