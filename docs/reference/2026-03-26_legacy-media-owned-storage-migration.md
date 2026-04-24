# Legacy Media Owned Storage Migration

## Goal

`60` moves current `companies.logo_url` / `photo_urls` off legacy GCS where possible and rewrites them to owned Supabase Storage URLs.

## Inputs

- source manifest: `tmp/task60-company-media-manifest.ndjson`
- copy result: `tmp/task60-company-media-copy.ndjson`
- apply summary: `tmp/task60-company-media-apply-summary.json`

## Result

- manifest rows: `558`
- copied successfully: `545`
- failed to copy: `13`
- updated companies: `503`

Post-apply company media state on `enjine-test`:

- owned logos: `480`
- owned photos: `65`
- legacy logos still referenced: `13`
- legacy photos still referenced: `0`

Representative owned URLs returned `200`:

- `https://oylzjgoudjlhfztvzrsf.supabase.co/storage/v1/object/public/companies/cmp_000bdc45a46bc4451c6b3a/logo.png`
- `https://oylzjgoudjlhfztvzrsf.supabase.co/storage/v1/object/public/companies/cmp_00f4aa6c78cbc06dc72599/logo.jpg`
- `https://oylzjgoudjlhfztvzrsf.supabase.co/storage/v1/object/public/companies/cmp_022659752df56c1ff5ba2f/logo.jpg`

## Remaining Legacy URLs

The remaining `13` logo URLs were kept on legacy GCS intentionally. They are reachable, but they violate current owned-storage expectations:

- oversized files
- unsupported MIME types:
  - `application/postscript`
  - `image/x-adobe-dng`
  - `image/gif`
  - `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
  - `image/heic`
- `audio/x-m4a`

These rows should not be rewritten to broken owned URLs. Current app behavior is preserved by leaving the original legacy URL in place.

## Follow-up: Task 61

`61` reduced the remaining legacy logos from `13` to `2` by converting image-like incompatible assets into JPEG owned media.

See:

- [2026-03-26_incompatible-legacy-media-rescue.md](./2026-03-26_incompatible-legacy-media-rescue.md)

## Notes

- `apply_company_media_manifest.mjs` now only trusts `replacementUrl` when `copyStatus === "copied"`.
- Raw `43-8` decision data showed `558` copy candidates. For current product tables, all of them mapped to `companies` media refs.
- This task does not yet move legacy media referenced only inside `legacy_entities` archive payloads.
