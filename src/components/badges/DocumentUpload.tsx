'use client'

import { useCallback, useRef, useState } from 'react'

const MAX_FILE_SIZE = 8 * 1024 * 1024 // 8MB

interface DocumentUploadProps {
  maxFiles: number
  acceptedTypes: string[]
  instructions: string
  files: File[]
  onFilesChange: (files: File[]) => void
  disabled?: boolean
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function DocumentUpload({
  maxFiles,
  acceptedTypes,
  instructions,
  files,
  onFilesChange,
  disabled,
}: DocumentUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [isDragOver, setIsDragOver] = useState(false)

  const validateAndAddFiles = useCallback(
    (newFiles: FileList | File[]) => {
      setError(null)
      const filesToAdd = Array.from(newFiles)

      // Validate file count
      if (files.length + filesToAdd.length > maxFiles) {
        setError(`最大${maxFiles}ファイルまでアップロードできます`)
        return
      }

      // Validate each file
      for (const file of filesToAdd) {
        if (file.size > MAX_FILE_SIZE) {
          setError(`${file.name} のサイズが8MBを超えています`)
          return
        }
        if (!acceptedTypes.includes(file.type)) {
          setError(`${file.name} は対応していないファイル形式です`)
          return
        }
      }

      onFilesChange([...files, ...filesToAdd])
    },
    [files, maxFiles, acceptedTypes, onFilesChange],
  )

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files && e.target.files.length > 0) {
      validateAndAddFiles(e.target.files)
    }
    // Reset input value so same file can be re-selected
    if (inputRef.current) inputRef.current.value = ''
  }

  function handleRemove(index: number) {
    onFilesChange(files.filter((_, i) => i !== index))
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault()
    if (!disabled) setIsDragOver(true)
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault()
    setIsDragOver(false)
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setIsDragOver(false)
    if (disabled) return
    if (e.dataTransfer.files.length > 0) {
      validateAndAddFiles(e.dataTransfer.files)
    }
  }

  return (
    <div className="space-y-3">
      {/* Drop area */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
          disabled
            ? 'border-stone-200 bg-stone-50 cursor-not-allowed'
            : isDragOver
              ? 'border-brand-primary bg-brand-primary/5'
              : 'border-stone-300 hover:border-brand-primary hover:bg-stone-50'
        }`}
      >
        <svg
          className="mx-auto h-10 w-10 text-stone-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
          />
        </svg>
        <p className="mt-2 text-sm text-stone-600">
          ファイルをドラッグ&ドロップまたはクリックで選択
        </p>
        <p className="mt-1 text-xs text-stone-400">{instructions}</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={acceptedTypes.join(',')}
          onChange={handleInputChange}
          disabled={disabled}
          className="hidden"
        />
      </div>

      {/* Error */}
      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}

      {/* File count */}
      <p className="text-xs text-stone-500">
        {files.length} / {maxFiles} ファイル
      </p>

      {/* File list */}
      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center justify-between bg-stone-50 border border-stone-200 rounded-lg px-3 py-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileIcon type={file.type} />
                <div className="min-w-0">
                  <p className="text-sm text-stone-700 truncate">{file.name}</p>
                  <p className="text-xs text-stone-400">{formatFileSize(file.size)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  handleRemove(index)
                }}
                disabled={disabled}
                aria-label={`${file.name} を削除`}
                className="ml-2 p-1 text-stone-400 hover:text-red-500 transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function FileIcon({ type }: { type: string }) {
  const isPdf = type === 'application/pdf'
  return (
    <svg className="w-5 h-5 flex-shrink-0 text-stone-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      {isPdf ? (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      ) : (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      )}
    </svg>
  )
}
