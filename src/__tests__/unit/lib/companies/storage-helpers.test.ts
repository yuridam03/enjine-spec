import { describe, it, expect } from 'vitest'
import { extractStoragePath, extractPhotoId } from '@/lib/companies/storage-helpers'

describe('extractStoragePath', () => {
  it('extracts path from standard Supabase public URL', () => {
    const url =
      'https://abc.supabase.co/storage/v1/object/public/companies/comp-id/logo.jpg'
    expect(extractStoragePath(url)).toBe('comp-id/logo.jpg')
  })

  it('extracts path from photo URL', () => {
    const url =
      'https://abc.supabase.co/storage/v1/object/public/companies/comp-id/photos/photo-id.png'
    expect(extractStoragePath(url)).toBe('comp-id/photos/photo-id.png')
  })

  it('handles URL-encoded characters', () => {
    const url =
      'https://abc.supabase.co/storage/v1/object/public/companies/comp-id/photos/%E3%83%86%E3%82%B9%E3%83%88.jpg'
    expect(extractStoragePath(url)).toBe('comp-id/photos/テスト.jpg')
  })

  it('returns null for non-matching URL', () => {
    expect(extractStoragePath('https://example.com/image.jpg')).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(extractStoragePath('')).toBeNull()
  })
})

describe('extractPhotoId', () => {
  it('extracts photoId from photo URL', () => {
    const url =
      'https://abc.supabase.co/storage/v1/object/public/companies/comp-id/photos/pht_SEED000000000000000001.jpg'
    expect(extractPhotoId(url)).toBe(
      'pht_SEED000000000000000001'
    )
  })

  it('extracts photoId from PNG URL', () => {
    const url =
      'https://abc.supabase.co/storage/v1/object/public/companies/comp-id/photos/abc123.png'
    expect(extractPhotoId(url)).toBe('abc123')
  })

  it('returns null for logo URL', () => {
    const url =
      'https://abc.supabase.co/storage/v1/object/public/companies/comp-id/logo.jpg'
    expect(extractPhotoId(url)).toBeNull()
  })

  it('returns null for non-matching URL', () => {
    expect(extractPhotoId('https://example.com/image.jpg')).toBeNull()
  })
})
