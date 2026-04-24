'use client'

import { ApplyForm } from './ApplyForm'

interface ApplyModalProps {
  projectId: string
  companyId: string
  onClose: () => void
  onSuccess: (status: string) => void
}

export function ApplyModal({ projectId, companyId, onClose, onSuccess }: ApplyModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-primary/50">
      <div className="relative mx-4 w-full max-w-md">
        <ApplyForm
          projectId={projectId}
          companyId={companyId}
          onSuccess={(status) => {
            onSuccess(status)
          }}
        />
        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full rounded-lg border border-stone-300 px-4 py-2 text-stone-700 hover:bg-stone-50"
        >
          キャンセル
        </button>
      </div>
    </div>
  )
}
