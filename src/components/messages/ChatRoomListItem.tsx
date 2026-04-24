'use client'

import Link from 'next/link'
import { UnreadCountBadge } from '@/components/ui/UnreadCountBadge'
import type { ChatRoomListItemResponse } from '@/lib/messages/helpers'

interface ChatRoomListItemProps {
  chatRoom: ChatRoomListItemResponse
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const dayMs = 86_400_000

  if (diff < dayMs) {
    return date.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })
  }
  if (diff < 7 * dayMs) {
    const days = ['日', '月', '火', '水', '木', '金', '土']
    return days[date.getDay()] + '曜日'
  }
  return date.toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })
}

export function ChatRoomListItem({ chatRoom }: ChatRoomListItemProps) {
  const { lastMessage, unreadCount } = chatRoom

  return (
    <Link
      href={`/messages/${chatRoom.id}`}
      prefetch={false}
      className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50 transition-colors"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-stone-900 truncate">
            {chatRoom.projectTitle}
          </h3>
          {lastMessage && (
            <span className="text-xs text-stone-500 flex-shrink-0">
              {formatTime(lastMessage.createdAt)}
            </span>
          )}
        </div>
        <p className="text-xs text-stone-500 truncate mt-0.5">
          {chatRoom.companyNames.join(' / ')}
        </p>
        {lastMessage && (
          <p className="text-sm text-stone-600 truncate mt-1">
            <span className="font-medium">{lastMessage.senderDisplayName}: </span>
            {lastMessage.hasAttachment && !lastMessage.content
              ? '添付ファイル'
              : lastMessage.content}
          </p>
        )}
      </div>
      <UnreadCountBadge count={unreadCount} className="min-w-5 px-1.5 py-1" />
    </Link>
  )
}
