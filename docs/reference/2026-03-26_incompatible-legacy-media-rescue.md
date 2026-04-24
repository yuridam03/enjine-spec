# Incompatible Legacy Media Rescue

## Goal

`61` rescues the `13` company logo refs that remained on legacy GCS after `60`, but only when they can be converted into a valid current image payload.

## Input

- source: `tmp/task60-company-media-copy.ndjson`
- rescue output: `tmp/task61-company-media-rescue.ndjson`
- apply summary: `tmp/task61-company-media-apply-summary.json`

## Result

- failed rows from `60`: `13`
- rescued to owned storage: `11`
- kept on legacy URL: `2`

Post-apply logo state on `enjine-test`:

- owned logos: `491`
- legacy logos: `2`

Representative rescued URLs returned `200`:

- `https://oylzjgoudjlhfztvzrsf.supabase.co/storage/v1/object/public/companies/cmp_22edeaeb2b51ce2ffe2608/logo.jpg`
- `https://oylzjgoudjlhfztvzrsf.supabase.co/storage/v1/object/public/companies/cmp_303abfdc4bbae45eb4f6cb/logo.jpg`
- `https://oylzjgoudjlhfztvzrsf.supabase.co/storage/v1/object/public/companies/cmp_3146bf02ab5102e782e04c/logo.jpg`

## Rescue Rule

- `convertible_image`
  - decode with `sips`
  - convert to JPEG
  - resize/compress until current 8MB limit is satisfied
  - upload to owned Supabase Storage
- `non_image`
  - do not overwrite `logo_url`
  - keep legacy URL as-is

## Convertible Formats Observed

Rescued successfully:

- `application/pdf`
- `image/png` (oversized)
- `image/x-adobe-dng`
- `image/gif`
- `image/heic`

## Remaining Exceptions

The remaining `2` legacy logo URLs are not image-like current assets:

- `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
- `video/mp4`

These should be treated as historical exceptions or raw archive payloads, not current `logo_url` candidates.
