'use client'

import Image from 'next/image'

interface MemberCardProps {
  member: {
    id: string
    displayName: string
    avatarUrl: string | null
    role: 'admin' | 'member'
    jobCategory: string | null
  }
  isAdmin: boolean
  isSelf: boolean
  onChangeRole?: (userId: string, newRole: 'admin' | 'member') => void
  onRemove?: (userId: string) => void
}

export function MemberCard({
  member,
  isAdmin,
  isSelf,
  onChangeRole,
  onRemove,
}: MemberCardProps) {
  const roleLabel = member.role === 'admin' ? '管理者' : 'メンバー'
  const showActions = isAdmin && !isSelf

  return (
    <div className="flex items-center justify-between border-b border-stone-100 py-3 last:border-b-0">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-200 text-sm font-bold text-stone-600">
          {member.avatarUrl ? (
            <Image
              src={member.avatarUrl}
              alt={member.displayName}
              width={40}
              height={40}
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            member.displayName.charAt(0)
          )}
        </div>
        <div>
          <p className="text-sm font-medium text-stone-900">
            {member.displayName}
            {isSelf && (
              <span className="ml-1 text-xs text-stone-400">(自分)</span>
            )}
          </p>
          <p className="text-xs text-stone-500">
            {roleLabel}
            {member.jobCategory && ` / ${member.jobCategory}`}
          </p>
        </div>
      </div>

      {showActions && (
        <div className="flex items-center gap-2">
          <select
            value={member.role}
            onChange={(e) =>
              onChangeRole?.(member.id, e.target.value as 'admin' | 'member')
            }
            className="rounded-md border border-stone-300 px-2 py-1 text-xs"
          >
            <option value="admin">管理者</option>
            <option value="member">メンバー</option>
          </select>
          <button
            type="button"
            onClick={() => onRemove?.(member.id)}
            className="rounded-md border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
          >
            除外
          </button>
        </div>
      )}
    </div>
  )
}
