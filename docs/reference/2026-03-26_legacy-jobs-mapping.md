# Legacy Jobs Migration Mapping

## Goal

`58` closes the remaining `legacy jobs -> current job_postings` gap left after `43-9`.

The target is not a perfect one-to-one schema restore. The target is:

- deterministic import into current `job_postings`
- valid current-company linkage
- enough required fields for current management UI and public XML feeds
- replayable reruns without duplicate buildup

## Source

Archive source:

- `legacy_entities`
- filter: `root_kind = 'jobs'`, `is_root = true`

Representative sample fields found in archived payloads:

- `status`
- `companyId`
- `title`
- `description`
- `validThrough`
- `employmentType`
- `employmentDetail`
- `constructionType`
- `jobLocation`
- `hiringOrganization`
- `baseSalary`
- `inexperiencedSalary`
- `experiencedSalary`
- `salaryModel`
- `workingType`
- `workingHours`
- `companyInfo`
- `dailyFlow`
- `cautionPoints`
- `jobType`
- `targetCandidates`
- `allowance`
- `salaryBonus`
- `holidaysVacations`
- `insuranceWelfare`
- `selectionProcess`
- `thumbnailUrl`
- `createdAt`
- `publishedAt`
- `publishUpdatedAt`
- `updatedAt`

## Embedded Hex Structures

Several legacy fields are not plain JSON objects. They are protobuf/datastore-style hex payloads.

Task `58` decodes these fields before mapping:

- `jobLocation`
- `hiringOrganization`
- `baseSalary`
- `inexperiencedSalary`
- `experiencedSalary`
- `workingType`
- `companyInfo`

Representative decoded shapes:

- `jobLocation.address.addressRegion`
- `jobLocation.address.addressLocality`
- `jobLocation.address.streetAddress`
- `baseSalary.value.value`
- `baseSalary.value.unitText`
- `workingType.type`
- `workingType.startTime`
- `workingType.endTime`
- `workingType.breakTime`

## Current Mapping Rules

| current field | rule |
| --- | --- |
| `id` | `stableId('jpst', 'legacy-job:<legacyId>')` |
| `company_id` | `stableId('cmp', 'legacy-company:<legacyCompanyId>')` |
| `reference_number` | `JP-LEGACY-<legacyId>` |
| `title` | cleaned legacy `title` |
| `description` | cleaned legacy `description`, fallback `求人詳細は面談時に説明` |
| `state` | decoded `jobLocation.address.addressRegion`, fallback `未設定` |
| `city` | decoded `jobLocation.address.addressLocality`, fallback `未設定` |
| `station` | fixed `null` |
| `salary` | decoded `baseSalary`, else decoded `inexperiencedSalary`, else decoded `experiencedSalary`, else normalized `salaryModel`, else fallback |
| `job_type` | legacy `employmentType` -> current enum |
| `benefits` | `allowance`, `salaryBonus`, `recommendedPoint` |
| `insurance` | `insuranceWelfare`, fallback text |
| `prevent_smoke` | `cautionPoints` if smoking-related, else default text |
| `working_hours` | decoded `workingType`, else `workingHours` |
| `holiday` | `holidaysVacations`, fallback text |
| `contract_period` | `employmentDetail`, else full-time fixed text |
| `requirements` | `constructionType` + `targetCandidates` |
| `headcount` | `headcount` / `peopleNum` / `recruitmentCount` if parseable |
| `education` | pass-through if present |
| `trial_period` | pass-through if present |
| `business_contents` | company name + construction type summary |
| `job_information` | `dailyFlow`, `selectionProcess`, `cautionPoints`, `targetCandidates` |
| `image_urls` | `thumbnailUrl` + decoded organization logo |
| `status` | see mapping below |
| `published_at` | `publishedAt` |
| `expires_at` | `validThrough` |
| `created_at` | `createdAt`, fallback publish timestamps |
| `updated_at` | `updatedAt`, fallback publish timestamps |

## Status Mapping

| legacy | current |
| --- | --- |
| `publish` | `published` |
| `updated_publish` | `published` |
| `repost_publish` | `published` |
| `pending` | `under_review` |
| `rejected` | `rejected` |
| `pause`, `expired`, `close`, `closed`, `ended`, `deleted` | `closed` |
| `draft`, unknown | `draft` |

## Import Boundary

Rows are skipped when:

- payload is empty
- `companyId` is missing
- current company cannot be resolved from imported legacy company ids
- `title` is empty

Rows are **not** skipped only because optional descriptive fields are missing. Required current fields are filled with migration-safe fallback text so that:

- current admin UI can open the row
- feed exports do not fail on null required columns

## Archive Linking

Imported legacy job roots update archive linkage:

- `legacy_entities.current_entity_type = 'job_posting'`
- `legacy_entities.current_entity_id = <current job_postings.id>`

This makes later reconciliation and rollback possible without rescanning raw exports.
