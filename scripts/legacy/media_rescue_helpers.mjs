import assert from 'node:assert/strict'

export const RESCUE_ATTEMPTS = [
  { maxSize: 1600, quality: 75 },
  { maxSize: 1280, quality: 70 },
  { maxSize: 1024, quality: 65 },
  { maxSize: 768, quality: 60 },
]

export function parseSipsProperties(output) {
  const result = {}
  for (const line of output.split('\n')) {
    const match = line.match(/^\s*([A-Za-z0-9_]+):\s*(.+?)\s*$/)
    if (!match) continue
    result[match[1]] = match[2]
  }
  return result
}

export function normalizeDetectedMime(value) {
  return (value ?? '').trim().toLowerCase()
}

export function isConvertibleImage({ detectedMime, sipsProperties }) {
  const mime = normalizeDetectedMime(detectedMime)
  const format = (sipsProperties.format ?? '').toLowerCase()
  const width = Number.parseFloat(sipsProperties.pixelWidth ?? 'NaN')
  const height = Number.parseFloat(sipsProperties.pixelHeight ?? 'NaN')

  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return false
  }

  if (format === 'bin' || format === 'm4a') {
    return false
  }

  if (mime.startsWith('image/')) return true
  if (mime === 'application/pdf') return true
  return false
}

export function classifyRescueCandidate({ detectedMime, sipsProperties }) {
  return isConvertibleImage({ detectedMime, sipsProperties })
    ? 'convertible_image'
    : 'non_image'
}

export function assertRescueAttemptConfig() {
  for (const attempt of RESCUE_ATTEMPTS) {
    assert(Number.isInteger(attempt.maxSize) && attempt.maxSize > 0)
    assert(Number.isInteger(attempt.quality) && attempt.quality > 0 && attempt.quality <= 100)
  }
}
