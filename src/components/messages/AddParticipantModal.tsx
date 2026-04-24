'use client'

import { useState, useEffect } from 'react'
import Image from 'next/image'

interface CompanyMember {
  id: string
  displayName: string
  avatarUrl: string | null
  companyId: string
  companyName: string
}

interface AddParticipantModalProps {
  chatRoomId: string
  companyIds: string[]
  existingParticipantIds: string[]
  onClose: () => void
  onAdded: () => void
}

export function AddParticipantModal({
  chatRoomId,
  companyIds,
  existingParticipantIds,
  onClose,
  onAdded,
}: AddParticipantModalProps) {
  const [members, setMembers] = useState<CompanyMember[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isAdding, setIsAdding] = useState<string | null>(null)

  useEffect(() => {
    const fetchMembers = async () => {
      try {
        // Fetch members from companies in this chat room
        const memberPromises = companyIds.map(async (companyId) => {
          const res = await fetch(`/api/companies/${companyId}/members`)
          if (!res.ok) return []
          const data = await res.json()
          return (data.members ?? []).map((m: Record<string, unknown>) => ({
            id: m.id as string,
            displayName: m.displayName as string,
            avatarUrl: m.avatarUrl as string | null,
            companyId: companyId,
            companyName: m.companyName as string ?? '',
          }))
        })
        const results = await Promise.all(memberPromises)
        const allMembers = results.flat().filter(
          (m) => !existingParticipantIds.includes(m.id)
        )
        setMembers(allMembers)
      } catch {
        console.error('Failed to fetch members')
      } finally {
        setIsLoading(false)
      }
    }
    fetchMembers()
  }, [companyIds, existingParticipantIds])

  const handleAdd = async (userId: string) => {
    setIsAdding(userId)
    try {
      const res = await fetch(`/api/chat-rooms/${chatRoomId}/participants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      })
      if (!res.ok) {
        const data = await res.json()
        alert(data.error || '追加に失敗しました')
        return
      }
      setMembers((prev) => prev.filter((m) => m.id !== userId))
      onAdded()
    } catch {
      alert('追加に失敗しました')
    } finally {
      setIsAdding(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-primary/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h3 className="text-base font-semibold">メンバーを追加</h3>
          <button onClick={onClose} className="text-stone-500 hover:text-stone-700 text-xl leading-none">&times;</button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {isLoading ? (
            <p className="text-center text-sm text-stone-500 py-4">読み込み中...</p>
          ) : members.length === 0 ? (
            <p className="text-center text-sm text-stone-500 py-4">追加可能なメンバーがいません</p>
          ) : (
            <div className="space-y-2">
              {members.map((m) => (
                <div key={m.id} className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {m.avatarUrl ? (
                      <Image src={m.avatarUrl} alt={m.displayName} width={32} height={32} className="h-8 w-8 rounded-full object-cover" unoptimized />
                    ) : (
                      <div className="h-8 w-8 rounded-full bg-stone-200 flex items-center justify-center">
                        <span className="text-xs text-stone-600">{m.displayName.charAt(0)}</span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-stone-900 truncate">{m.displayName}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleAdd(m.id)}
                    disabled={isAdding === m.id}
                    className="text-sm text-brand-primary hover:text-brand-primary font-medium disabled:opacity-50"
                  >
                    {isAdding === m.id ? '追加中...' : '追加'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
