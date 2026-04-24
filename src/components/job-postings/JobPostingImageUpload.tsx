'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import Image from 'next/image'
import { MAX_IMAGES } from '@/lib/job-postings/constants'

const MAX_FILE_SIZE = 8_388_608 // 8 MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png'] as const

interface JobPostingImageUploadProps {
  jobPostingId: string
  initialImages: string[]
  onImagesChange?: (imageUrls: string[]) => void
  apiBasePath?: string
  authRedirectPath?: string
}

export function JobPostingImageUpload({
  jobPostingId,
  initialImages,
  onImagesChange,
  apiBasePath = '/api/job-postings',
  authRedirectPath = '/auth/login',
}: JobPostingImageUploadProps) {
  const [images, setImages] = useState<string[]>(initialImages ?? [])
  const [isUploading, setIsUploading] = useState(false)
  const [deletingUrl, setDeletingUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const isAtLimit = images.length >= MAX_IMAGES

  useEffect(() => {
    setImages(initialImages ?? [])
  }, [initialImages])

  const updateImages = useCallback(
    (nextImages: string[]) => {
      setImages(nextImages)
      onImagesChange?.(nextImages)
    },
    [onImagesChange]
  )

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return

      setError(null)

      if (file.size > MAX_FILE_SIZE) {
        setError('ファイルサイズは8MB以下にしてください')
        return
      }
      if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) {
        setError('JPEGまたはPNGのみアップロードできます')
        return
      }

      setIsUploading(true)

      try {
        const formData = new FormData()
        formData.append('file', file)

        const res = await fetch(`${apiBasePath}/${jobPostingId}/photos`, {
          method: 'POST',
          body: formData,
        })

        if (res.ok || res.status === 201) {
          const data = await res.json()
          updateImages(data.imageUrls)
        } else if (res.status === 401 || res.status === 403) {
          window.location.href = authRedirectPath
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
    [jobPostingId, updateImages]
  )

  const handleDelete = useCallback(
    async (imageUrl: string) => {
      if (!confirm('この写真を削除しますか？')) return

      setDeletingUrl(imageUrl)
      setError(null)

      try {
        const res = await fetch(`${apiBasePath}/${jobPostingId}/photos`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: imageUrl }),
        })

        if (res.ok) {
          const data = await res.json()
          updateImages(data.imageUrls)
        } else if (res.status === 401 || res.status === 403) {
          window.location.href = authRedirectPath
        } else {
          const data = await res.json()
          setError(data.error || '削除に失敗しました')
        }
      } catch {
        setError('通信エラーが発生しました')
      } finally {
        setDeletingUrl(null)
      }
    },
    [apiBasePath, authRedirectPath, jobPostingId, updateImages]
  )

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-bold text-stone-900">求人画像</h2>

      {images.length === 0 && !isUploading && (
        <p className="text-sm text-stone-500">求人画像はまだ登録されていません</p>
      )}

      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {images.map((url, index) => {
            const isDeleting = deletingUrl === url

            return (
              <div key={url} className="group relative aspect-square overflow-hidden rounded-lg">
                <Image
                  src={url}
                  alt={`求人写真 ${index + 1}`}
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
                    disabled={!!deletingUrl}
                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand-primary/60 text-white opacity-0 transition-opacity group-hover:opacity-100"
                    aria-label="求人画像を削除"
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
          disabled={isUploading || isAtLimit || !!deletingUrl}
          className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          {isUploading ? 'アップロード中...' : '求人画像を追加'}
        </button>
        {isAtLimit && (
          <p className="mt-1 text-sm text-brand-secondary">
            最大{MAX_IMAGES}枚です
          </p>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        onChange={handleFileSelect}
        className="hidden"
        aria-label="求人画像ファイルを選択"
      />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <p className="text-xs text-stone-500">
        最大{MAX_IMAGES}枚まで（JPEG / PNG、8MB以下）
      </p>
    </div>
  )
}
