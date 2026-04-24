'use client'

import { useState } from 'react'
import Image from 'next/image'
import { AddParticipantModal } from './AddParticipantModal'

interface Participant {
  id: string
  displayName: string
  avatarUrl: string | null
  companyId: string
  companyName: string
}

interface ParticipantListProps {
  chatRoomId: string
  participants: Participant[]
  currentUserId: string
  currentUserCompanyId: string
  companyIds: string[]
  onParticipantsChanged: () => void
}

export function ParticipantList({
  chatRoomId,
  participants,
  currentUserId,
  currentUserCompanyId,
  companyIds,
  onParticipantsChanged,
}: ParticipantListProps) {
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isRemoving, setIsRemoving] = useState<string | null>(null)

  const handleRemove = async (userId: string) => {
    if (!confirm('このメンバーをチャットから除外しますか？')) return
    setIsRemoving(userId)
    try {
      const res = await fetch(`/api/chat-rooms/${chatRoomId}/participants/${userId}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const data = await res.json()
        alert(data.error || '除外に失敗しました')
        return
      }
      onParticipantsChanged()
    } catch {
      alert('除外に失敗しました')
    } finally {
      setIsRemoving(null)
    }
  }

  const canManage = (participant: Participant) => {
    if (participant.id === currentUserId) return false
    return currentUserCompanyId === participant.companyId
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-stone-900">
          参加者 ({participants.length})
        </h3>
        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-brand-primary hover:bg-brand-primary-light/40 hover:text-brand-primary"
        >
          メンバーを追加
        </button>
      </div>
      <div className="space-y-2">
        {participants.map((p) => (
          <div key={p.id} className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              {p.avatarUrl ? (
                <Image src={p.avatarUrl} alt={p.displayName} width={28} height={28} className="h-7 w-7 rounded-full object-cover" unoptimized />
              ) : (
                <div className="h-7 w-7 rounded-full bg-stone-200 flex items-center justify-center">
                  <span className="text-xs text-stone-600">{p.displayName.charAt(0)}</span>
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-stone-900 truncate">{p.displayName}</p>
                <p className="text-xs text-stone-500 truncate">{p.companyName}</p>
              </div>
            </div>
            {canManage(p) && (
              <button
                onClick={() => handleRemove(p.id)}
                disabled={isRemoving === p.id}
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-red-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
              >
                {isRemoving === p.id ? '...' : '除外'}
              </button>
            )}
          </div>
        ))}
      </div>
      {isModalOpen && (
        <AddParticipantModal
          chatRoomId={chatRoomId}
          companyIds={companyIds}
          existingParticipantIds={participants.map((p) => p.id)}
          onClose={() => setIsModalOpen(false)}
          onAdded={onParticipantsChanged}
        />
      )}
    </div>
  )
}
