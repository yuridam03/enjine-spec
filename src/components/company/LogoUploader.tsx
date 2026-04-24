'use client'

import { useState, useRef, useCallback } from 'react'
import Image from 'next/image'
import { MAX_FILE_SIZE, ALLOWED_IMAGE_TYPES } from '@/lib/companies/constants'

interface LogoUploaderProps {
  companyId: string
  currentLogoUrl: string | null
  companyName: string
}

export function LogoUploader({
  companyId,
  currentLogoUrl,
  companyName,
}: LogoUploaderProps) {
  const [logoUrl, setLogoUrl] = useState<string | null>(currentLogoUrl)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return

      setError(null)

      // クライアントサイドバリデーション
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

      // プレビュー表示
      const preview = URL.createObjectURL(file)
      setPreviewUrl(preview)
      setIsUploading(true)

      try {
        const formData = new FormData()
        formData.append('file', file)

        const res = await fetch(`/api/companies/${companyId}/logo`, {
          method: 'POST',
          body: formData,
        })

        if (res.ok) {
          const data = await res.json()
          setLogoUrl(data.logoUrl)
          setPreviewUrl(null)
          URL.revokeObjectURL(preview)
        } else if (res.status === 401 || res.status === 403) {
          window.location.href = '/auth/login'
        } else {
          const data = await res.json()
          setError(data.error || 'アップロードに失敗しました')
          setPreviewUrl(null)
          URL.revokeObjectURL(preview)
        }
      } catch {
        setError('通信エラーが発生しました')
        setPreviewUrl(null)
        URL.revokeObjectURL(preview)
      } finally {
        setIsUploading(false)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
      }
    },
    [companyId]
  )

  const handleDelete = useCallback(async () => {
    if (!logoUrl) return
    if (!confirm('ロゴを削除しますか？')) return

    setIsDeleting(true)
    setError(null)

    try {
      const res = await fetch(`/api/companies/${companyId}/logo`, {
        method: 'DELETE',
      })

      if (res.ok) {
        setLogoUrl(null)
      } else if (res.status === 401 || res.status === 403) {
        window.location.href = '/auth/login'
      } else {
        const data = await res.json()
        setError(data.error || '削除に失敗しました')
      }
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setIsDeleting(false)
    }
  }, [companyId, logoUrl])

  const displayUrl = previewUrl || logoUrl

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-bold text-stone-900">ロゴ</h2>

      <div className="flex items-center gap-4">
        {displayUrl ? (
          <div className="relative h-20 w-20 overflow-hidden rounded-full">
            <Image
              src={displayUrl}
              alt="企業ロゴ"
              fill
              className="object-cover"
              sizes="80px"
            />
            {isUploading && (
              <div className="absolute inset-0 flex items-center justify-center bg-brand-primary/40">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-white border-t-transparent" />
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-stone-200">
            <span className="text-xl font-bold text-stone-500">
              {companyName.charAt(0)}
            </span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading || isDeleting}
            className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            {isUploading ? 'アップロード中...' : 'ロゴを変更'}
          </button>

          {logoUrl && !isUploading && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting}
              className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              {isDeleting ? '削除中...' : 'ロゴを削除'}
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        onChange={handleFileSelect}
        className="hidden"
        aria-label="ロゴファイルを選択"
      />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <p className="text-xs text-stone-500">JPEG / PNG、8MB以下</p>
    </div>
  )
}
