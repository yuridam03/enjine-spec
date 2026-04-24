'use client'

import { ChatRoomListItem } from './ChatRoomListItem'
import type { ChatRoomListItemResponse } from '@/lib/messages/helpers'

interface ChatRoomListProps {
  chatRooms: ChatRoomListItemResponse[]
}

export function ChatRoomList({ chatRooms }: ChatRoomListProps) {
  if (chatRooms.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-stone-500">
        <p className="text-lg font-medium">メッセージはありません</p>
        <p className="mt-1 text-sm">マッチングが成立するとチャットが開始されます</p>
      </div>
    )
  }

  return (
    <div className="divide-y divide-stone-200">
      {chatRooms.map((room) => (
        <ChatRoomListItem key={room.id} chatRoom={room} />
      ))}
    </div>
  )
}
