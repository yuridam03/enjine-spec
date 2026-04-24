'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import NotificationList from '@/components/notifications/NotificationList'
import { UnreadCountBadge } from '@/components/ui/UnreadCountBadge'

export default function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [unreadCount, setUnreadCount] = useState(0)
  const latestFetchIdRef = useRef(0)

  const fetchUnreadCount = useCallback(async () => {
    const requestId = ++latestFetchIdRef.current

    try {
      const res = await fetch('/api/notifications/unread-count')
      if (!res.ok) return
      const data = await res.json()
      if (requestId === latestFetchIdRef.current) {
        setUnreadCount(Number(data.unreadCount ?? 0))
      }
    } catch {
      // Silently fail
    }
  }, [])

  useEffect(() => {
    const loadUnreadCount = async () => {
      await fetchUnreadCount()
    }

    void loadUnreadCount()

    const handleNotificationRead = () => {
      void fetchUnreadCount()
    }

    window.addEventListener('notification-read', handleNotificationRead)
    return () => {
      window.removeEventListener('notification-read', handleNotificationRead)
    }
  }, [fetchUnreadCount])

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch('/api/notifications/read-all', { method: 'PATCH' })
      if (res.ok) {
        setUnreadCount(0)
        window.dispatchEvent(new CustomEvent('notification-read'))
        setRefreshKey(k => k + 1)
      }
    } catch {
      // Silently fail
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between px-4 py-4 border-b border-stone-200">
        <h1 className="font-serif text-xl font-bold text-stone-900">通知</h1>
        <button
          onClick={handleMarkAllRead}
          className="text-sm text-brand-primary hover:text-brand-primary transition-colors"
        >
          すべて既読にする
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex border-b border-stone-200">
        <button
          onClick={() => setUnreadOnly(false)}
          className={`flex-1 py-3 text-sm font-medium text-center transition-colors ${
            !unreadOnly
              ? 'text-brand-primary border-b-2 border-brand-primary'
              : 'text-stone-500 hover:text-stone-700'
          }`}
        >
          すべて
        </button>
        <button
          onClick={() => setUnreadOnly(true)}
          aria-label={unreadCount > 0 ? `未読 (${unreadCount}件)` : '未読'}
          className={`flex-1 py-3 text-sm font-medium text-center transition-colors ${
            unreadOnly
              ? 'text-brand-primary border-b-2 border-brand-primary'
              : 'text-stone-500 hover:text-stone-700'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <span>未読</span>
            <UnreadCountBadge count={unreadCount} />
          </span>
        </button>
      </div>

      <NotificationList key={`${unreadOnly}-${refreshKey}`} unreadOnly={unreadOnly} />
    </div>
  )
}
