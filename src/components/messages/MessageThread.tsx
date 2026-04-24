'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { MessageBubble } from './MessageBubble'
import { MessageInput } from './MessageInput'
import {
  useChatRoomPolling,
  usePageVisibility,
  useRealtimeMessages,
} from '@/hooks/useRealtimeMessages'
import type { MessageResponse } from '@/lib/messages/helpers'
import { isSupabaseRealtimeDisabled } from '@/lib/config/runtime'

interface MessageThreadProps {
  chatRoomId: string
  currentUserId: string
  /** 終了承認後など、閲覧のみ */
  messagingReadOnly?: boolean
}

export function MessageThread({
  chatRoomId,
  currentUserId,
  messagingReadOnly = false,
}: MessageThreadProps) {
  const [messages, setMessages] = useState<MessageResponse[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const isInitialLoad = useRef(true)
  const isPageVisible = usePageVisibility()
  const isPageVisibleRef = useRef(isPageVisible)
  const realtimeRefetchState = useRef({ inFlight: false, queued: false })
  const latestReadTimestampRef = useRef<string | null>(null)
  const inFlightReadTimestampsRef = useRef<Set<string>>(new Set())

  // Fetch messages
  const fetchMessages = useCallback(
    async (beforeTimestamp?: string, beforeId?: string) => {
      const params = new URLSearchParams()
      if (beforeTimestamp && beforeId) {
        params.set('before_timestamp', beforeTimestamp)
        params.set('before_id', beforeId)
      }
      const res = await fetch(`/api/chat-rooms/${chatRoomId}/messages?${params}`)
      if (!res.ok) throw new Error('Failed to fetch messages')
      return res.json()
    },
    [chatRoomId]
  )

  const markMessagesRead = useCallback(
    async (beforeTimestamp?: string) => {
      if (!beforeTimestamp) return

      if (
        latestReadTimestampRef.current === beforeTimestamp ||
        inFlightReadTimestampsRef.current.has(beforeTimestamp)
      ) {
        return
      }

      inFlightReadTimestampsRef.current.add(beforeTimestamp)

      try {
        await fetch(`/api/chat-rooms/${chatRoomId}/messages/read`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ beforeTimestamp }),
        })
      } catch {
        // Best-effort read sync.
      } finally {
        inFlightReadTimestampsRef.current.delete(beforeTimestamp)
        latestReadTimestampRef.current = beforeTimestamp
      }
    },
    [chatRoomId]
  )

  const fetchLatestRealtimeMessage = useCallback(async () => {
    if (realtimeRefetchState.current.inFlight) {
      realtimeRefetchState.current.queued = true
      return
    }

    realtimeRefetchState.current.inFlight = true

    try {
      do {
        realtimeRefetchState.current.queued = false

        const res = await fetch(`/api/chat-rooms/${chatRoomId}/messages?limit=1`)
        if (!res.ok) return

        const data = await res.json()
        if (data.messages.length === 0) return

        const newMsg = data.messages[0] as MessageResponse
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id)) return prev
          return [...prev, newMsg]
        })

        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
        void markMessagesRead(newMsg.createdAt)
      } while (realtimeRefetchState.current.queued)
    } catch (err) {
      console.error('Failed to fetch new message:', err)
    } finally {
      realtimeRefetchState.current.inFlight = false
    }
  }, [chatRoomId, markMessagesRead])

  // Initial load
  useEffect(() => {
    const load = async () => {
      try {
        setIsLoading(true)
        const data = await fetchMessages()
        setMessages(data.messages.reverse())
        setHasMore(data.hasMore)
      } catch (err) {
        console.error('Failed to load messages:', err)
      } finally {
        setIsLoading(false)
        isInitialLoad.current = false
      }
    }
    load()
  }, [fetchMessages])

  // Auto-scroll on new messages
  useEffect(() => {
    if (!isInitialLoad.current) return
    bottomRef.current?.scrollIntoView()
  }, [messages.length])

  // Mark as read when messages are displayed
  useEffect(() => {
    if (messages.length === 0) return

    const lastMsg = messages[messages.length - 1]
    void markMessagesRead(lastMsg.createdAt)
  }, [markMessagesRead, messages])

  // Realtime subscription
  useRealtimeMessages(chatRoomId, (_payload) => {
    if (!isPageVisibleRef.current) return
    void fetchLatestRealtimeMessage()
  })

  useEffect(() => {
    if (!isPageVisibleRef.current && isPageVisible) {
      void fetchLatestRealtimeMessage()
    }

    isPageVisibleRef.current = isPageVisible
  }, [fetchLatestRealtimeMessage, isPageVisible])

  useChatRoomPolling(15_000, () => {
    void fetchLatestRealtimeMessage()
  }, isSupabaseRealtimeDisabled() && isPageVisible)

  // Load older messages
  const loadMore = async () => {
    if (isLoadingMore || !hasMore || messages.length === 0) return
    setIsLoadingMore(true)

    const oldestMsg = messages[0]
    try {
      const data = await fetchMessages(oldestMsg.createdAt, oldestMsg.id)
      const olderMessages = data.messages.reverse()
      setMessages((prev) => [...olderMessages, ...prev])
      setHasMore(data.hasMore)
    } catch (err) {
      console.error('Failed to load more:', err)
    } finally {
      setIsLoadingMore(false)
    }
  }

  // Handle scroll to detect loading more
  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    if (el.scrollTop < 100 && hasMore && !isLoadingMore) {
      loadMore()
    }
  }

  // Send message
  const handleSend = async (content: string, files?: File[]) => {
    setIsSending(true)
    try {
      let res: Response
      if (files && files.length > 0) {
        const formData = new FormData()
        formData.append('content', content)
        files.forEach((f) => formData.append('attachments', f))
        res = await fetch(`/api/chat-rooms/${chatRoomId}/messages`, {
          method: 'POST',
          body: formData,
        })
      } else {
        res = await fetch(`/api/chat-rooms/${chatRoomId}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content }),
        })
      }

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to send message')
      }

      const data = await res.json()
      setMessages((prev) => [...prev, data.message])
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    } catch (err) {
      console.error('Send failed:', err)
      alert(err instanceof Error ? err.message : 'メッセージの送信に失敗しました')
    } finally {
      setIsSending(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <p className="text-stone-500">読み込み中...</p>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto p-4 space-y-2"
      >
        {isLoadingMore && (
          <div className="text-center py-2">
            <span className="text-sm text-stone-500">読み込み中...</span>
          </div>
        )}
        {hasMore && !isLoadingMore && (
          <button
            onClick={loadMore}
            className="w-full text-center py-2 text-sm text-brand-primary hover:text-brand-primary"
          >
            過去のメッセージを読み込む
          </button>
        )}
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            isOwn={msg.senderUserId === currentUserId}
          />
        ))}
        <div ref={bottomRef} />
      </div>
      <MessageInput onSend={handleSend} isSending={isSending} readOnly={messagingReadOnly} />
    </div>
  )
}
