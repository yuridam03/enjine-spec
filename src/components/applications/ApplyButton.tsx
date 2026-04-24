'use client'

import Link from 'next/link'

interface ApplyButtonProps {
  projectId: string
  companyId: string
  isOwnProject: boolean
  companyStatus: string | null
  existingApplicationStatus: string | null
}

export function ApplyButton({
  projectId,
  companyId,
  isOwnProject,
  companyStatus,
  existingApplicationStatus,
}: ApplyButtonProps) {
  if (isOwnProject) return null

  if (!companyStatus) {
    return (
      <p className="text-sm text-stone-500">
        メッセージを送るには企業に所属する必要があります
      </p>
    )
  }

  if (companyStatus !== 'active') {
    return (
      <button
        disabled
        className="w-full cursor-not-allowed rounded-lg bg-stone-300 px-6 py-3 text-stone-500"
      >
        本登録が必要です
      </button>
    )
  }

  if (existingApplicationStatus) {
    const statusLabel = {
      pending: '応募済み（審査中）',
      approved: '応募承認済み',
      rejected: '応募見送り',
    }[existingApplicationStatus] ?? '応募済み'

    return (
      <div className="rounded-lg border border-brand-primary bg-brand-primary-light px-6 py-3 text-center text-brand-primary">
        {statusLabel}
      </div>
    )
  }

  return (
    <Link
      href={`/projects/${projectId}/apply`}
      className="flex w-full items-center justify-center rounded-lg bg-brand-primary px-6 py-3 font-bold text-white transition-colors hover:bg-brand-primary-hover"
    >
      メッセージを送る
    </Link>
  )
}
