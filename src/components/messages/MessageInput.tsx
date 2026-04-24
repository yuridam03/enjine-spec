'use client'

import { useState, useRef } from 'react'
import { FileUploadPreview } from './FileUploadPreview'

interface MessageInputProps {
  onSend: (content: string, files?: File[]) => Promise<void>
  isSending: boolean
  /** トークルーム終了後など、送信不可のとき */
  readOnly?: boolean
}

const MAX_FILES = 5
const MAX_FILE_SIZE = 8 * 1024 * 1024 // 8MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'application/pdf']

export function MessageInput({ onSend, isSending, readOnly }: MessageInputProps) {
  const [content, setContent] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = content.trim()
    if (!trimmed && files.length === 0) return

    await onSend(trimmed, files.length > 0 ? files : undefined)
    setContent('')
    setFiles([])
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? [])
    const validFiles = selected.filter((f) => {
      if (!ALLOWED_TYPES.includes(f.type)) {
        alert(`${f.name}: 対応していないファイル形式です`)
        return false
      }
      if (f.size > MAX_FILE_SIZE) {
        alert(`${f.name}: ファイルサイズが8MBを超えています`)
        return false
      }
      return true
    })

    setFiles((prev) => {
      const combined = [...prev, ...validFiles]
      if (combined.length > MAX_FILES) {
        alert(`ファイルは最大${MAX_FILES}件まで添付できます`)
        return combined.slice(0, MAX_FILES)
      }
      return combined
    })

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index))
  }

  if (readOnly) {
    return (
      <div className="flex-shrink-0 border-t border-stone-200 bg-stone-100 px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-3">
        <p className="py-2 text-center text-sm text-stone-600">
          このトークルームは終了しているため、メッセージを送信できません。
        </p>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex-shrink-0 border-t border-stone-200 bg-white px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-3"
    >
      {files.length > 0 && (
        <div className="mb-2 flex max-h-[min(30vh,9rem)] flex-wrap gap-2 overflow-y-auto">
          {files.map((file, i) => (
            <FileUploadPreview key={i} file={file} onRemove={() => removeFile(i)} />
          ))}
        </div>
      )}
      <div className="flex min-w-0 items-end gap-2">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="min-h-11 min-w-11 flex-shrink-0 rounded-lg p-2 text-stone-500 hover:bg-stone-100 hover:text-stone-700"
          title="ファイルを添付"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.pdf"
          multiple
          onChange={handleFileSelect}
          className="hidden"
        />
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="メッセージを入力..."
          rows={1}
          className="min-w-0 flex-1 resize-none rounded-lg border border-stone-300 px-3 py-2 text-base outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary sm:text-sm"
          style={{ maxHeight: '120px' }}
        />
        <button
          type="submit"
          disabled={isSending || (!content.trim() && files.length === 0)}
          className="min-h-11 flex-shrink-0 rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSending ? '送信中...' : '送信'}
        </button>
      </div>
    </form>
  )
}
