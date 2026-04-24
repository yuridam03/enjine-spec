'use client'

import { useState } from 'react'
import { isMessageImageUrl } from '@/lib/messages/linkify'

interface FileAttachmentProps {
  url: string
  isOwn: boolean
}

export function FileAttachment({ url, isOwn }: FileAttachmentProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const isImage = isMessageImageUrl(url)

  if (isImage && !imageFailed) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer">
        <img
          src={url}
          alt="添付画像"
          className="max-h-60 max-w-full rounded-lg object-contain"
          onError={() => setImageFailed(true)}
        />
      </a>
    )
  }

  const label = isImage ? '画像を開く' : 'PDFファイル'

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
        isOwn ? 'bg-brand-primary-hover hover:bg-brand-primary-hover' : 'bg-stone-200 hover:bg-stone-300'
      }`}
    >
      <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </svg>
      <span className="truncate">{label}</span>
    </a>
  )
}
