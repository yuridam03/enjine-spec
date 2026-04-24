'use client'

import Image from 'next/image'
import Link from 'next/link'

interface UserSummaryItemProps {
  user: {
    id: string
    displayName: string
    avatarUrl: string | null
    jobCategory: string | null
    qualifications: string[]
  }
}

export function UserSummaryItem({ user }: UserSummaryItemProps) {
  return (
    <Link
      href={`/search/users/${user.id}`}
      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-stone-50"
    >
      <div className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full bg-stone-200">
        {user.avatarUrl ? (
          <Image src={user.avatarUrl} alt="" fill className="object-cover" unoptimized />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-stone-400">
            {user.displayName.charAt(0)}
          </div>
        )}
      </div>
      <span className="truncate font-medium text-stone-900">{user.displayName}</span>
      {user.jobCategory && (
        <span className="shrink-0 text-xs text-stone-500">{user.jobCategory}</span>
      )}
    </Link>
  )
}
