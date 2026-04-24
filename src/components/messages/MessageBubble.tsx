'use client'

import Image from 'next/image'
import { FileAttachment } from './FileAttachment'
import type { MessageResponse } from '@/lib/messages/helpers'
import { linkifyMessageText } from '@/lib/messages/linkify'

interface MessageBubbleProps {
  message: MessageResponse
  isOwn: boolean
}

function formatMessageTime(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })
}

export function MessageBubble({ message, isOwn }: MessageBubbleProps) {
  const contentParts = linkifyMessageText(message.content)
  const isSystem = message.messageKind === 'system'

  if (isSystem) {
    return (
      <div className="flex justify-center">
        <div className="max-w-[85%] rounded-2xl border border-stone-200 bg-stone-50 px-4 py-2 text-center">
          <div className="mb-1">
            <span className="inline-flex rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-stone-600">
              システム
            </span>
          </div>
          <p className="text-sm whitespace-pre-wrap break-words text-stone-700">
            {contentParts.map((part, index) =>
              part.type === 'link' ? (
                <a
                  key={`${part.type}-${index}`}
                  href={part.value}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-brand-primary underline underline-offset-2"
                >
                  {part.value}
                </a>
              ) : (
                <span key={`${part.type}-${index}`}>{part.value}</span>
              )
            )}
          </p>
          {message.attachmentUrls.length > 0 && (
            <div className={`${message.content ? 'mt-2' : ''} space-y-1 text-left`}>
              {message.attachmentUrls.map((url, i) => (
                <FileAttachment key={i} url={url} isOwn={false} />
              ))}
            </div>
          )}
          <div className="mt-1">
            <span className="text-[10px] text-stone-400">{formatMessageTime(message.createdAt)}</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[75%] ${isOwn ? 'order-1' : 'order-1'}`}>
        {!isOwn && (
          <div className="flex items-center gap-1.5 mb-1">
            {message.senderAvatarUrl ? (
              <Image
                src={message.senderAvatarUrl}
                alt={message.senderDisplayName}
                width={20}
                height={20}
                className="h-5 w-5 rounded-full object-cover"
                unoptimized
              />
            ) : (
              <div className="h-5 w-5 rounded-full bg-stone-300 flex items-center justify-center">
                <span className="text-[10px] text-stone-600">
                  {message.senderDisplayName.charAt(0)}
                </span>
              </div>
            )}
            <span className="text-xs text-stone-500">{message.senderDisplayName}</span>
            <span className="text-xs text-stone-400">({message.senderCompanyName})</span>
          </div>
        )}

        <div
          className={`rounded-2xl px-4 py-2 ${
            isOwn ? 'bg-brand-primary text-white' : 'bg-stone-100 text-stone-900'
          }`}
        >
          {message.content && (
            <p className="text-sm whitespace-pre-wrap break-words">
              {contentParts.map((part, index) =>
                part.type === 'link' ? (
                  <a
                    key={`${part.type}-${index}`}
                    href={part.value}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`underline underline-offset-2 break-all ${
                      isOwn ? 'text-white' : 'text-brand-primary'
                    }`}
                  >
                    {part.value}
                  </a>
                ) : (
                  <span key={`${part.type}-${index}`}>{part.value}</span>
                )
              )}
            </p>
          )}
          {message.attachmentUrls.length > 0 && (
            <div className={`${message.content ? 'mt-2' : ''} space-y-1`}>
              {message.attachmentUrls.map((url, i) => (
                <FileAttachment key={i} url={url} isOwn={isOwn} />
              ))}
            </div>
          )}
        </div>

        <div className={`mt-0.5 ${isOwn ? 'text-right' : 'text-left'}`}>
          <span className="text-[10px] text-stone-400">
            {formatMessageTime(message.createdAt)}
          </span>
        </div>
      </div>
    </div>
  )
}
