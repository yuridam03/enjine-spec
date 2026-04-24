'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'

export default function NotificationSettingsPage() {
  const [lineEnabled, setLineEnabled] = useState(true)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications/settings')
      if (!res.ok) throw new Error('Failed to fetch settings')
      const data = await res.json()
      setLineEnabled(data.lineNotificationEnabled)
    } catch {
      setError('設定の取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSettings()
  }, [fetchSettings])

  const handleToggle = async () => {
    const newValue = !lineEnabled
    setLineEnabled(newValue)
    setSaving(true)
    setError(null)

    try {
      const res = await fetch('/api/notifications/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lineNotificationEnabled: newValue }),
      })
      if (!res.ok) {
        setLineEnabled(!newValue)
        throw new Error('Failed to update settings')
      }
    } catch {
      setLineEnabled(!newValue)
      setError('設定の更新に失敗しました')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-stone-200 rounded w-1/3" />
          <div className="h-16 bg-stone-200 rounded" />
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="px-4 py-4 border-b border-stone-200">
        <div className="flex items-center gap-2 mb-1">
          <Link
            href="/notifications"
            className="text-stone-500 hover:text-stone-700 transition-colors"
          >
            ← 通知一覧
          </Link>
        </div>
        <h1 className="font-serif text-xl font-bold text-stone-900">通知設定</h1>
      </div>

      <div className="px-4 py-6">
        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between p-4 bg-white rounded-lg border border-stone-200">
          <div>
            <h2 className="text-base font-medium text-stone-900">LINE通知</h2>
            <p className="text-sm text-stone-500 mt-1">
              新規応募・マッチング成立・新着メッセージをLINEで受け取る
            </p>
          </div>
          <button
            onClick={handleToggle}
            disabled={saving}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-brand-primary focus:ring-offset-2 disabled:opacity-50 ${
              lineEnabled ? 'bg-brand-primary' : 'bg-stone-200'
            }`}
            role="switch"
            aria-checked={lineEnabled}
            aria-label="LINE通知"
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                lineEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  )
}
