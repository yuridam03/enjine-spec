# Media / URL Migration Notes

## Goal

`43-8` inventories URL-bearing legacy payload fields, probes reachability, and decides whether current test data should:

- keep the existing URL
- treat the URL as a future copy candidate
- drop the URL as missing

## Scope

Primary current-table impact in `43-8` is limited to company media fields:

- `companies.logo_url`
- `companies.photo_urls`

The broader URL inventory also records:

- corporate websites
- social links
- legacy document/media URLs that are not yet mapped into current product tables

## Decision Rule

- reachable media on legacy storage hosts such as `storage.googleapis.com/engin-prod.appspot.com`
  - `copy`
- reachable external websites / social URLs
  - `keep`
- unreachable URLs
  - `missing`

For `enjine-test`, `copy` URLs are still left in place unless explicitly missing. The actual binary migration is deferred until the host inventory is stable.

## 43-8 Result

Inventory was executed against `legacy_entities` on `enjine-test`.

- scanned legacy entities: `127179`
- matched entities with at least one URL: `2317`
- extracted refs: `2783`
- unique URLs: `1919`

Ref mix:

- `external_url`: `2125`
- `document`: `100`
- `media`: `558`

Decision summary after reachability probe:

- `keep`: `2177`
- `copy`: `558`
- `missing`: `48`

Top host:

- `storage.googleapis.com`: `2372`

Current company media alignment:

- `company_logo:copy`: `493`
- `company_photo:copy`: `65`
- current-table updates required: `0`

Meaning:

- imported `companies.logo_url` / `photo_urls` are already aligned with the reachable legacy media set
- reachable legacy GCS media should be treated as copy candidates for future owned storage migration
- missing URLs are mostly website/social links, not current company logo/photo fields

## Follow-up: Task 60

Owned storage migration is now recorded separately in:

- [2026-03-26_legacy-media-owned-storage-migration.md](./2026-03-26_legacy-media-owned-storage-migration.md)

Current-table outcome after `60`:

- `545 / 558` company media refs copied to Supabase Storage
- `13` legacy logo URLs intentionally kept because they exceeded current file-size or MIME constraints
