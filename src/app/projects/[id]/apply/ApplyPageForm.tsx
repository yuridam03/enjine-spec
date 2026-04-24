'use client'

import { useRouter } from 'next/navigation'
import { ApplyForm } from '@/components/applications/ApplyForm'

export function ApplyPageForm({
  projectId,
  companyId,
}: {
  projectId: string
  companyId: string
}) {
  const router = useRouter()
  return (
    <ApplyForm
      projectId={projectId}
      companyId={companyId}
      onSuccess={() => {
        router.push(`/projects/${projectId}`)
        router.refresh()
      }}
    />
  )
}
