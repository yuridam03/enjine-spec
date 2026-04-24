'use client'

import { useState, useEffect, useCallback } from 'react'
import { ChatRoomList } from '@/components/messages/ChatRoomList'
import { useChatRoomPolling, usePageVisibility } from '@/hooks/useRealtimeMessages'
import {
  sortChatRoomsByLatestActivity,
  type ChatRoomListItemResponse,
} from '@/lib/messages/helpers'

export default function MessagesPage() {
  const [chatRooms, setChatRooms] = useState<ChatRoomListItemResponse[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const isPageVisible = usePageVisibility()

  const fetchChatRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/chat-rooms')
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setChatRooms(sortChatRoomsByLatestActivity(data.chatRooms ?? []))
    } catch (err) {
      console.error('Failed to fetch chat rooms:', err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isPageVisible) return
    void fetchChatRooms()
  }, [fetchChatRooms, isPageVisible])

  // Poll every 30 seconds for updates
  useChatRoomPolling(30000, fetchChatRooms, isPageVisible)

  return (
    <div className="min-h-screen bg-stone-50">
      <div className="mx-auto max-w-2xl">
        <div className="bg-white border-b border-stone-200 px-4 py-3">
          <h1 className="font-serif text-lg font-bold text-stone-900">メッセージ</h1>
        </div>
        {isLoading ? (
          <div className="flex justify-center py-16">
            <p className="text-stone-500">読み込み中...</p>
          </div>
        ) : (
          <ChatRoomList chatRooms={chatRooms} />
        )}
      </div>
    </div>
  )
}
