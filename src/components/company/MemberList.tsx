'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { MemberCard } from './MemberCard'

interface Member {
  id: string
  displayName: string
  avatarUrl: string | null
  role: 'admin' | 'member'
  jobCategory: string | null
  createdAt: string
}

interface MemberListProps {
  companyId: string
  members: Member[]
  currentUserId: string
  isAdmin: boolean
}

export function MemberList({
  companyId,
  members,
  currentUserId,
  isAdmin,
}: MemberListProps) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)

  const handleChangeRole = useCallback(
    async (userId: string, newRole: 'admin' | 'member') => {
      if (isProcessing) return
      setIsProcessing(true)
      setError(null)

      try {
        const res = await fetch(
          `/api/companies/${companyId}/members/${userId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: newRole }),
          }
        )

        if (res.ok) {
          router.refresh()
        } else {
          const data = await res.json()
          setError(data.error || '権限変更に失敗しました')
        }
      } catch {
        setError('通信エラーが発生しました')
      } finally {
        setIsProcessing(false)
      }
    },
    [companyId, isProcessing, router]
  )

  const handleRemove = useCallback(
    async (userId: string) => {
      if (isProcessing) return

      const target = members.find((m) => m.id === userId)
      const confirmed = window.confirm(
        `${target?.displayName ?? 'このメンバー'}を除外しますか？`
      )
      if (!confirmed) return

      setIsProcessing(true)
      setError(null)

      try {
        const res = await fetch(
          `/api/companies/${companyId}/members/${userId}`,
          { method: 'DELETE' }
        )

        if (res.ok) {
          router.refresh()
        } else {
          const data = await res.json()
          setError(data.error || 'メンバー除外に失敗しました')
        }
      } catch {
        setError('通信エラーが発生しました')
      } finally {
        setIsProcessing(false)
      }
    },
    [companyId, isProcessing, members, router]
  )

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <h3 className="mb-3 font-serif text-sm font-semibold text-stone-900">
        メンバー一覧（{members.length}名）
      </h3>

      {error && (
        <p className="mb-3 text-sm text-red-600">{error}</p>
      )}

      <div>
        {members.map((member) => (
          <MemberCard
            key={member.id}
            member={member}
            isAdmin={isAdmin}
            isSelf={member.id === currentUserId}
            onChangeRole={isAdmin ? handleChangeRole : undefined}
            onRemove={isAdmin ? handleRemove : undefined}
          />
        ))}
      </div>
    </div>
  )
}
