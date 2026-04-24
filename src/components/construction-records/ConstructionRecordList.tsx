'use client'

import { useState, useEffect, useCallback } from 'react'
import { ConstructionRecordItem } from './ConstructionRecordItem'
import { ConstructionRecordForm } from './ConstructionRecordForm'

interface ConstructionRecord {
  id: string
  userId: string
  content: string
  count: number
  yearsOfExperience: number
  createdAt: string
  updatedAt: string
}

interface ConstructionRecordListProps {
  userId: string
  isOwner: boolean
}

export function ConstructionRecordList({ userId, isOwner }: ConstructionRecordListProps) {
  const [records, setRecords] = useState<ConstructionRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingRecord, setEditingRecord] = useState<ConstructionRecord | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const fetchRecords = useCallback(async () => {
    try {
      const res = await fetch(`/api/users/${userId}/construction-records`)
      if (!res.ok) {
        if (res.status === 401) {
          window.location.href = '/auth/login'
          return
        }
        if (res.status === 403) {
          try {
            const json = await res.json()
            setError(json.error || 'アクセス権限がありません')
          } catch {
            setError('アクセス権限がありません')
          }
          return
        }
        throw new Error('Failed to fetch')
      }
      const data = await res.json()
      setRecords(data.constructionRecords)
      setError(null)
    } catch {
      setError('施工実績の取得に失敗しました')
    } finally {
      setIsLoading(false)
    }
  }, [userId])

  useEffect(() => {
    fetchRecords()
  }, [fetchRecords])

  const handleCreate = async (data: {
    content: string
    count: number
    yearsOfExperience: number
  }) => {
    setIsSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`/api/users/${userId}/construction-records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      if (!res.ok) {
        try {
          const json = await res.json()
          setError(json.error || '追加に失敗しました')
        } catch {
          setError('追加に失敗しました')
        }
        return
      }

      setShowForm(false)
      await fetchRecords()
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdate = async (data: {
    content: string
    count: number
    yearsOfExperience: number
  }) => {
    if (!editingRecord) return
    setIsSubmitting(true)
    setError(null)
    try {
      const res = await fetch(
        `/api/users/${userId}/construction-records/${editingRecord.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      )

      if (!res.ok) {
        try {
          const json = await res.json()
          setError(json.error || '更新に失敗しました')
        } catch {
          setError('更新に失敗しました')
        }
        return
      }

      setEditingRecord(null)
      await fetchRecords()
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async (recordId: string) => {
    if (!confirm('この施工実績を削除しますか？')) return
    setDeletingId(recordId)
    setError(null)
    try {
      const res = await fetch(
        `/api/users/${userId}/construction-records/${recordId}`,
        { method: 'DELETE' }
      )

      if (!res.ok && res.status !== 204) {
        try {
          const json = await res.json()
          setError(json.error || '削除に失敗しました')
        } catch {
          setError('削除に失敗しました')
        }
        return
      }

      await fetchRecords()
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setDeletingId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="py-4 text-center text-sm text-stone-500">
        読み込み中...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-stone-900">施工実績</h3>
        {isOwner && !showForm && !editingRecord && (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="rounded-lg bg-brand-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-primary-hover"
          >
            施工実績を追加
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {showForm && (
        <ConstructionRecordForm
          onSubmit={handleCreate}
          onCancel={() => setShowForm(false)}
          isSubmitting={isSubmitting}
        />
      )}

      {records.length === 0 && !showForm ? (
        <p className="text-sm text-stone-500">施工実績はまだ登録されていません</p>
      ) : (
        <div className="space-y-3">
          {records.map((record) =>
            editingRecord?.id === record.id ? (
              <ConstructionRecordForm
                key={record.id}
                initialValues={{
                  content: record.content,
                  count: record.count,
                  yearsOfExperience: record.yearsOfExperience,
                }}
                onSubmit={handleUpdate}
                onCancel={() => setEditingRecord(null)}
                isSubmitting={isSubmitting}
              />
            ) : (
              <ConstructionRecordItem
                key={record.id}
                record={record}
                isOwner={isOwner}
                onEdit={() => {
                  setEditingRecord(record)
                  setShowForm(false)
                }}
                onDelete={() => handleDelete(record.id)}
                isDeleting={deletingId === record.id}
              />
            )
          )}
        </div>
      )}
    </div>
  )
}
