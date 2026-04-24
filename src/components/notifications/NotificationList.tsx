'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import NotificationItem from './NotificationItem'
import type { NotificationType } from '@/types/domain'

interface NotificationData {
  id: string
  userId: string
  type: NotificationType
  title: string
  body: string
  referenceId: string | null
  isRead: boolean
  createdAt: string
}

interface NotificationListProps {
  unreadOnly: boolean
}

export default function NotificationList({ unreadOnly }: NotificationListProps) {
  const [notifications, setNotifications] = useState<NotificationData[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const observerRef = useRef<HTMLDivElement | null>(null)

  const fetchNotifications = useCallback(async (cursor?: string) => {
    const params = new URLSearchParams()
    params.set('limit', '20')
    if (unreadOnly) params.set('unreadOnly', 'true')
    if (cursor) params.set('cursor', cursor)

    const res = await fetch(`/api/notifications?${params.toString()}`)
    if (!res.ok) return null
    return res.json()
  }, [unreadOnly])

  // Initial load
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setNotifications([])
      setNextCursor(null)
      const data = await fetchNotifications()
      if (cancelled) return
      if (data) {
        setNotifications(data.notifications)
        setNextCursor(data.nextCursor)
      }
      setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [fetchNotifications])

  // Load more (infinite scroll)
  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    const data = await fetchNotifications(nextCursor)
    if (data) {
      setNotifications(prev => [...prev, ...data.notifications])
      setNextCursor(data.nextCursor)
    }
    setLoadingMore(false)
  }, [nextCursor, loadingMore, fetchNotifications])

  // IntersectionObserver for infinite scroll
  useEffect(() => {
    const el = observerRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && nextCursor && !loadingMore) {
          loadMore()
        }
      },
      { threshold: 0.1 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [nextCursor, loadingMore, loadMore])

  const handleMarkRead = async (id: string) => {
    try {
      const res = await fetch(`/api/notifications/${id}`, { method: 'PATCH' })
      if (res.ok) {
        if (unreadOnly) {
          setNotifications(prev => prev.filter(n => n.id !== id))
        } else {
          setNotifications(prev =>
            prev.map(n => n.id === id ? { ...n, isRead: true } : n)
          )
        }
        window.dispatchEvent(new CustomEvent('notification-read'))
      }
    } catch {
      // Silently fail
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-stone-900" />
      </div>
    )
  }

  if (notifications.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-stone-500">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
          stroke="currentColor"
          className="w-12 h-12 mb-3 text-stone-300"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
          />
        </svg>
        <p className="text-sm">{unreadOnly ? '未読の通知はありません' : '通知はありません'}</p>
      </div>
    )
  }

  return (
    <div>
      {notifications.map(notification => (
        <NotificationItem
          key={notification.id}
          id={notification.id}
          type={notification.type}
          title={notification.title}
          body={notification.body}
          referenceId={notification.referenceId}
          isRead={notification.isRead}
          createdAt={notification.createdAt}
          onMarkRead={handleMarkRead}
        />
      ))}

      {/* Infinite scroll trigger */}
      <div ref={observerRef} className="h-4" />

      {loadingMore && (
        <div className="flex items-center justify-center py-4">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-stone-600" />
        </div>
      )}
    </div>
  )
}
