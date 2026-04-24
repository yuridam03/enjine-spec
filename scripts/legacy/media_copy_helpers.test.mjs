import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildCompanyMediaTarget,
  createMediaManifestId,
  inferMediaExtension,
  isLegacyMediaUrl,
} from './media_copy_helpers.mjs'

test('isLegacyMediaUrl matches supported hosts only', () => {
  assert.equal(
    isLegacyMediaUrl('https://storage.googleapis.com/engin-prod.appspot.com/company/logo.png'),
    true,
  )
  assert.equal(
    isLegacyMediaUrl('https://firebasestorage.googleapis.com/v0/b/engin-prod.appspot.com/o/logo'),
    true,
  )
  assert.equal(isLegacyMediaUrl('https://example.com/logo.png'), false)
  assert.equal(isLegacyMediaUrl('not-a-url'), false)
})

test('inferMediaExtension prefers content type and normalizes jpeg', () => {
  assert.equal(
    inferMediaExtension({
      sourceUrl: 'https://storage.googleapis.com/engin-prod.appspot.com/logo.jpeg',
      contentType: 'image/jpeg; charset=binary',
    }),
    'jpg',
  )
  assert.equal(
    inferMediaExtension({
      sourceUrl: 'https://storage.googleapis.com/engin-prod.appspot.com/logo.webp?token=abc',
    }),
    'webp',
  )
  assert.equal(
    inferMediaExtension({
      sourceUrl: 'https://storage.googleapis.com/engin-prod.appspot.com/logo',
    }),
    'jpg',
  )
})

test('buildCompanyMediaTarget is deterministic for logos and photos', () => {
  const logo = buildCompanyMediaTarget({
    companyId: 'cmp_123',
    sourceHint: 'company_logo',
    sourceUrl: 'https://storage.googleapis.com/engin-prod.appspot.com/logo.png',
  })
  assert.deepEqual(logo, {
    bucket: 'companies',
    path: 'cmp_123/logo.png',
    ext: 'png',
  })

  const photo = buildCompanyMediaTarget({
    companyId: 'cmp_123',
    sourceHint: 'company_photo',
    sourceUrl: 'https://storage.googleapis.com/engin-prod.appspot.com/photo.jpg',
  })
  assert.equal(photo.bucket, 'companies')
  assert.match(photo.path, /^cmp_123\/photos\/legacy_[a-f0-9]{24}\.jpg$/)
})

test('createMediaManifestId is stable for the same row', () => {
  const input = {
    companyId: 'cmp_123',
    sourceHint: 'company_logo',
    sourceUrl: 'https://storage.googleapis.com/engin-prod.appspot.com/logo.png',
  }
  assert.equal(createMediaManifestId(input), createMediaManifestId(input))
})
