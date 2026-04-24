'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import Image from 'next/image'
import type { ProjectAttachment } from '@/lib/projects/attachments'

const MAX_FILE_SIZE = 8_388_608 // 8 MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const

interface ProjectAttachmentUploadProps {
  /** When null on create flow, `onRequestProjectId` runs before upload/delete (after first save). */
  projectId: string | null
  initialAttachments: ProjectAttachment[]
  onAttachmentsChange?: (attachments: ProjectAttachment[]) => void
  /** Create a draft row and return its id (e.g. first file before explicit「下書き保存」). */
  onRequestProjectId?: () => Promise<string | null>
  apiBasePath?: string
  authRedirectPath?: string
}

function formatFileSize(size: number): string {
  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)}MB`
  }
  if (size >= 1024) {
    return `${(size / 1024).toFixed(1)}KB`
  }
  return `${size}B`
}

export function ProjectAttachmentUpload({
  projectId,
  initialAttachments,
  onAttachmentsChange,
  onRequestProjectId,
  apiBasePath = '/api/projects',
  authRedirectPath = '/auth/login',
}: ProjectAttachmentUploadProps) {
  const [attachments, setAttachments] = useState<ProjectAttachment[]>(initialAttachments ?? [])
  const [isUploading, setIsUploading] = useState(false)
  const [deletingPath, setDeletingPath] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setAttachments(initialAttachments ?? [])
  }, [initialAttachments])

  const syncAttachments = useCallback(
    (nextAttachments: ProjectAttachment[]) => {
      setAttachments(nextAttachments)
      onAttachmentsChange?.(nextAttachments)
    },
    [onAttachmentsChange]
  )

  const resolveEffectiveProjectId = useCallback(async (): Promise<string | null> => {
    if (projectId) return projectId
    if (!onRequestProjectId) {
      setError('添付の準備に失敗しました。画面を再読み込みしてください')
      return null
    }
    const id = await onRequestProjectId()
    if (!id) {
      setError('案件名を入力するか、入力内容のエラーを修正してから添付を追加してください')
      return null
    }
    return id
  }, [projectId, onRequestProjectId])

  const handleFileSelect = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      if (!file) return

      setError(null)

      if (file.size > MAX_FILE_SIZE) {
        setError('ファイルサイズは8MB以下にしてください')
        return
      }

      if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) {
        setError('JPEG、PNG、PDFのみアップロードできます')
        return
      }

      const effectiveId = await resolveEffectiveProjectId()
      if (!effectiveId) {
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
        return
      }

      setIsUploading(true)

      try {
        const formData = new FormData()
        formData.append('file', file)

        const res = await fetch(`${apiBasePath}/${effectiveId}/attachments`, {
          method: 'POST',
          body: formData,
        })

        if (res.ok || res.status === 201) {
          const data = await res.json()
          syncAttachments(data.attachments)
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
    [apiBasePath, authRedirectPath, resolveEffectiveProjectId, syncAttachments]
  )

  const handleDelete = useCallback(
    async (attachment: ProjectAttachment) => {
      if (!confirm(`「${attachment.fileName}」を削除しますか？`)) return

      setDeletingPath(attachment.path)
      setError(null)

      try {
        const effectiveId = await resolveEffectiveProjectId()
        if (!effectiveId) {
          setDeletingPath(null)
          return
        }

        const res = await fetch(`${apiBasePath}/${effectiveId}/attachments`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: attachment.path }),
        })

        if (res.ok) {
          const data = await res.json()
          syncAttachments(data.attachments)
        } else if (res.status === 401 || res.status === 403) {
          window.location.href = authRedirectPath
        } else {
          const data = await res.json()
          setError(data.error || '削除に失敗しました')
        }
      } catch {
        setError('通信エラーが発生しました')
      } finally {
        setDeletingPath(null)
      }
    },
    [apiBasePath, authRedirectPath, resolveEffectiveProjectId, syncAttachments]
  )

  const imageAttachments = attachments.filter((attachment) => attachment.kind === 'image')
  const documentAttachments = attachments.filter((attachment) => attachment.kind === 'document')

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-stone-900">添付ファイル</h2>
        <p className="mt-1 text-sm text-stone-500">
          画像や資料ファイルを任意で追加できます。案件名を入力済みなら、下書き保存前でも追加できます（初回追加時に下書きが自動作成されます）。
        </p>
      </div>

      {imageAttachments.length === 0 && documentAttachments.length === 0 && !isUploading && (
        <p className="text-sm text-stone-500">添付ファイルはまだ登録されていません</p>
      )}

      {imageAttachments.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-stone-700">画像</p>
          <div className="grid grid-cols-3 gap-2">
            {imageAttachments.map((attachment, index) => {
              const isDeleting = deletingPath === attachment.path

              return (
                <div
                  key={attachment.path}
                  className="group relative aspect-square overflow-hidden rounded-lg"
                >
                  <Image
                    src={attachment.publicUrl}
                    alt={`案件添付画像 ${index + 1}`}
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
                      onClick={() => handleDelete(attachment)}
                      disabled={!!deletingPath}
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand-primary/60 text-white opacity-0 transition-opacity group-hover:opacity-100"
                      aria-label={`${attachment.fileName}を削除`}
                    >
                      <span className="text-xs font-bold">&times;</span>
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {documentAttachments.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-stone-700">資料ファイル</p>
          <ul className="space-y-2">
            {documentAttachments.map((attachment) => (
              <li
                key={attachment.path}
                className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 p-3"
              >
                <div className="min-w-0">
                  <a
                    href={attachment.publicUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate text-sm font-medium text-brand-primary hover:underline"
                  >
                    {attachment.fileName}
                  </a>
                  <p className="mt-1 text-xs text-stone-500">
                    {attachment.contentType} / {formatFileSize(attachment.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(attachment)}
                  disabled={!!deletingPath}
                  className="rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                  aria-label={`${attachment.fileName}を削除`}
                >
                  削除
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading || !!deletingPath}
          className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          {isUploading ? 'アップロード中...' : '画像・資料を追加'}
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        onChange={handleFileSelect}
        className="hidden"
        aria-label="添付ファイルを選択"
      />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <p className="text-xs text-stone-500">
        JPEG / PNG / PDF、8MB以下
      </p>
    </div>
  )
}
