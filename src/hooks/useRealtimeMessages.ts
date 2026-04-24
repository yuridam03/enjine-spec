'use client'

import { useEffect, useRef, useCallback, useSyncExternalStore } from 'react'
import { createClient } from '@/lib/supabase/client'
import { isSupabaseRealtimeDisabled } from '@/lib/config/runtime'

interface NewMessagePayload {
  messageId: string
  chatRoomId: string
  createdAt: string
}

function subscribeToVisibilityChange(onStoreChange: () => void) {
  if (typeof document === 'undefined') {
    return () => {}
  }

  document.addEventListener('visibilitychange', onStoreChange)
  return () => {
    document.removeEventListener('visibilitychange', onStoreChange)
  }
}

function getPageVisibilitySnapshot() {
  if (typeof document === 'undefined') {
    return true
  }

  return document.visibilityState !== 'hidden'
}

export function usePageVisibility() {
  return useSyncExternalStore(
    subscribeToVisibilityChange,
    getPageVisibilitySnapshot,
    () => true
  )
}

export function useRealtimeMessages(
  chatRoomId: string | null,
  onNewMessage: (payload: NewMessagePayload) => void
) {
  const callbackRef = useRef(onNewMessage)
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(null)

  useEffect(() => {
    callbackRef.current = onNewMessage
  }, [onNewMessage])

  useEffect(() => {
    if (!chatRoomId) return
    if (isSupabaseRealtimeDisabled()) return

    const supabase = createClient()
    const channel = supabase.channel(`chat:${chatRoomId}`)
    channelRef.current = channel

    channel
      .on('broadcast', { event: 'new_message' }, (payload) => {
        callbackRef.current(payload.payload as NewMessagePayload)
      })
      .subscribe()

    return () => {
      if (channelRef.current === channel) {
        channelRef.current = null
      }
      void supabase.removeChannel(channel)
    }
  }, [chatRoomId])
}

export function useChatRoomPolling(
  intervalMs: number,
  onPoll: () => void,
  enabled: boolean = true
) {
  const pollRef = useRef(onPoll)

  useEffect(() => {
    pollRef.current = onPoll
  }, [onPoll])

  useEffect(() => {
    if (!enabled) return

    const id = setInterval(() => {
      pollRef.current()
    }, intervalMs)

    return () => clearInterval(id)
  }, [intervalMs, enabled])
}

export function useUnreadCount() {
  const fetchUnreadCount = useCallback(async (): Promise<number> => {
    try {
      const res = await fetch('/api/chat-rooms/unread-count')
      if (!res.ok) return 0
      const data = await res.json()
      return data.unreadCount ?? 0
    } catch {
      return 0
    }
  }, [])

  return { fetchUnreadCount }
}
