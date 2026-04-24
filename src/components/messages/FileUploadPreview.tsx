'use client'

import { useMemo } from 'react'
import Image from 'next/image'

interface FileUploadPreviewProps {
  file: File
  onRemove: () => void
}

export function FileUploadPreview({ file, onRemove }: FileUploadPreviewProps) {
  const previewUrl = useMemo(() => {
    if (file.type.startsWith('image/')) {
      return URL.createObjectURL(file)
    }
    return null
  }, [file])

  return (
    <div className="relative group">
      {previewUrl ? (
        <Image
          src={previewUrl}
          alt={file.name}
          width={64}
          height={64}
          className="h-16 w-16 rounded-lg object-cover border border-stone-200"
          unoptimized
        />
      ) : (
        <div className="h-16 w-16 rounded-lg border border-stone-200 bg-stone-50 flex flex-col items-center justify-center">
          <svg className="w-5 h-5 text-stone-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
          </svg>
          <span className="text-[9px] text-stone-500 mt-0.5 truncate max-w-[56px]">PDF</span>
        </div>
      )}
      <button
        type="button"
        onClick={onRemove}
        className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-red-500 text-white flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity"
      >
        ×
      </button>
    </div>
  )
}
