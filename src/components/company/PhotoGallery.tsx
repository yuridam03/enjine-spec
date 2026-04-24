'use client'

import { useState, useRef, useCallback } from 'react'
import Image from 'next/image'
import {
  MAX_FILE_SIZE,
  ALLOWED_IMAGE_TYPES,
  MAX_COMPANY_PHOTOS,
} from '@/lib/companies/constants'
import { extractPhotoId } from '@/lib/companies/storage-helpers'

interface PhotoGalleryProps {
  companyId: string
  initialPhotos: string[]
}

export function PhotoGallery({ companyId, initialPhotos }: PhotoGalleryProps) {
  const [photos, setPhotos] = useState<string[]>(initialPhotos)
  const [isUploading, setIsUploading] = useState(false)
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const isAtLimit = photos.length >= MAX_COMPANY_PHOTOS

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return

      setError(null)

      if (file.size > MAX_FILE_SIZE) {
        setError('ファイルサイズは8MB以下にしてください')
        return
      }
      if (
        !(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)
      ) {
        setError('JPEGまたはPNGのみアップロードできます')
        return
      }

      setIsUploading(true)

      try {
        const formData = new FormData()
        formData.append('file', file)

        const res = await fetch(`/api/companies/${companyId}/photos`, {
          method: 'POST',
          body: formData,
        })

        if (res.ok || res.status === 201) {
          const data = await res.json()
          setPhotos(data.photoUrls)
        } else if (res.status === 401 || res.status === 403) {
          window.location.href = '/auth/login'
        } else {
          const data = await res.json()
          setError(data.error || 'アップロードに失敗しました')
        }
      } catch {
        setError('通信エラーが発生しました')
      } finally {
        setIsUploading(false)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
      }
    },
    [companyId]
  )

  const handleDelete = useCallback(
    async (photoUrl: string) => {
      const photoId = extractPhotoId(photoUrl)
      if (!photoId) return
      if (!confirm('この施工実績画像を削除しますか？')) return

      setDeletingPhotoId(photoId)
      setError(null)

      try {
        const res = await fetch(
          `/api/companies/${companyId}/photos/${photoId}`,
          { method: 'DELETE' }
        )

        if (res.ok) {
          const data = await res.json()
          setPhotos(data.photoUrls)
        } else if (res.status === 401 || res.status === 403) {
          window.location.href = '/auth/login'
        } else {
          const data = await res.json()
          setError(data.error || '削除に失敗しました')
        }
      } catch {
        setError('通信エラーが発生しました')
      } finally {
        setDeletingPhotoId(null)
      }
    },
    [companyId]
  )

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-bold text-stone-900">施工実績</h2>

      {photos.length === 0 && !isUploading && (
        <p className="text-sm text-stone-500">施工実績はまだ登録されていません</p>
      )}

      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((url, index) => {
            const photoId = extractPhotoId(url)
            const isDeleting = deletingPhotoId === photoId

            return (
              <div key={url} className="group relative aspect-square overflow-hidden rounded-lg">
                <Image
                  src={url}
                  alt={`施工実績画像 ${index + 1}`}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 33vw, 200px"
                />
                {isDeleting && (
                  <div className="absolute inset-0 flex items-center justify-center bg-brand-primary/40">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  </div>
                )}
                {!isDeleting && (
                  <button
                    type="button"
                    onClick={() => handleDelete(url)}
                    disabled={!!deletingPhotoId}
                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand-primary/70 text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                    aria-label="施工実績画像を削除"
                  >
                    <span className="text-xs font-bold">&times;</span>
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading || isAtLimit || !!deletingPhotoId}
          className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          {isUploading ? 'アップロード中...' : '施工実績を追加'}
        </button>
        {isAtLimit && (
          <p className="mt-1 text-sm text-yellow-600">
            最大{MAX_COMPANY_PHOTOS}枚です
          </p>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        onChange={handleFileSelect}
        className="hidden"
        aria-label="施工実績画像ファイルを選択"
      />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <p className="text-xs text-stone-500">
        最大{MAX_COMPANY_PHOTOS}枚まで（JPEG / PNG、8MB以下）
      </p>
    </div>
  )
}
