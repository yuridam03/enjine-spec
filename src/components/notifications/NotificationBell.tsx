'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { UnreadCountBadge } from '@/components/ui/UnreadCountBadge'
import { createClient } from '@/lib/supabase/client'
import { isSupabaseRealtimeDisabled } from '@/lib/config/runtime'

const POLLING_INTERVAL = 60_000

interface NotificationBellProps {
  userId: string
}

export default function NotificationBell({ userId }: NotificationBellProps) {
  const router = useRouter()
  const [unreadCount, setUnreadCount] = useState(0)
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const latestFetchIdRef = useRef(0)

  const fetchUnreadCount = useCallback(async () => {
    const requestId = ++latestFetchIdRef.current

    try {
      const res = await fetch('/api/notifications/unread-count')
      if (res.ok) {
        const { unreadCount: count } = await res.json()
        if (requestId === latestFetchIdRef.current) {
          setUnreadCount(count)
        }
      }
    } catch {
      // Silently fail — next poll or realtime will update
    }
  }, [])

  const startPollingFallback = useCallback(() => {
    if (pollingRef.current) return
    pollingRef.current = setInterval(fetchUnreadCount, POLLING_INTERVAL)
  }, [fetchUnreadCount])

  const stopPollingFallback = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current)
      pollingRef.current = null
    }
  }, [])

  useEffect(() => {
    // Initial fetch (async in microtask to avoid sync setState in effect)
    const init = async () => { await fetchUnreadCount() }
    init()

    const realtimeDisabled = isSupabaseRealtimeDisabled()
    let supabase: ReturnType<typeof createClient> | null = null
    let channel: ReturnType<ReturnType<typeof createClient>['channel']> | null = null

    if (realtimeDisabled) {
      startPollingFallback()
    } else {
      supabase = createClient()
      channel = supabase
        .channel(`notifications-${userId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${userId}`,
          },
          () => {
            fetchUnreadCount()
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${userId}`,
          },
          () => {
            fetchUnreadCount()
          }
        )
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            startPollingFallback()
          } else if (status === 'SUBSCRIBED') {
            stopPollingFallback()
          }
        })
    }

    // Visibility change handler
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchUnreadCount()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    // Custom event from NotificationList for read sync
    const handleNotificationRead = () => {
      fetchUnreadCount()
    }
    window.addEventListener('notification-read', handleNotificationRead)

    return () => {
      if (supabase && channel) {
        void supabase.removeChannel(channel)
      }
      stopPollingFallback()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('notification-read', handleNotificationRead)
    }
  }, [userId, fetchUnreadCount, startPollingFallback, stopPollingFallback])

  return (
    <button
      onClick={() => router.push('/notifications')}
      className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-stone-600 transition-colors hover:text-brand-primary"
      aria-label={`通知${unreadCount > 0 ? ` (${unreadCount}件の未読)` : ''}`}
    >
      {/* Bell icon SVG */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth={1.5}
        stroke="currentColor"
        className="w-6 h-6"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
        />
      </svg>

      {/* Badge */}
      <UnreadCountBadge
        count={unreadCount}
        tone="danger"
        hideFromAssistiveTech
        className="absolute -right-0.5 -top-0.5"
      />
    </button>
  )
}
