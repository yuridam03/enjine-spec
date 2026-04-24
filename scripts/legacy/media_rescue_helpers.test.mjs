import assert from 'node:assert/strict'
import test from 'node:test'

import {
  RESCUE_ATTEMPTS,
  assertRescueAttemptConfig,
  classifyRescueCandidate,
  parseSipsProperties,
} from './media_rescue_helpers.mjs'

test('parseSipsProperties reads key/value output', () => {
  const parsed = parseSipsProperties(`
/tmp/in.file
  format: heic
  pixelWidth: 4624
  pixelHeight: 2084
`)

  assert.equal(parsed.format, 'heic')
  assert.equal(parsed.pixelWidth, '4624')
  assert.equal(parsed.pixelHeight, '2084')
})

test('classifyRescueCandidate detects convertible image and pdf', () => {
  assert.equal(
    classifyRescueCandidate({
      detectedMime: 'image/heic',
      sipsProperties: { format: 'heic', pixelWidth: '4624', pixelHeight: '2084' },
    }),
    'convertible_image',
  )

  assert.equal(
    classifyRescueCandidate({
      detectedMime: 'application/pdf',
      sipsProperties: { format: 'pdf', pixelWidth: '842', pixelHeight: '595' },
    }),
    'convertible_image',
  )
})

test('classifyRescueCandidate rejects non-image payloads', () => {
  assert.equal(
    classifyRescueCandidate({
      detectedMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sipsProperties: { format: 'bin', pixelWidth: '<nil>', pixelHeight: '<nil>' },
    }),
    'non_image',
  )

  assert.equal(
    classifyRescueCandidate({
      detectedMime: 'audio/x-m4a',
      sipsProperties: { format: 'm4a', pixelWidth: '<nil>', pixelHeight: '<nil>' },
    }),
    'non_image',
  )
})

test('rescue attempts stay within expected bounds', () => {
  assert.ok(RESCUE_ATTEMPTS.length >= 3)
  assert.doesNotThrow(() => assertRescueAttemptConfig())
})
