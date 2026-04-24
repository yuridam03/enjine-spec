'use client'

interface ConstructionRecordItemProps {
  record: {
    id: string
    content: string
    count: number
    yearsOfExperience: number
  }
  isOwner: boolean
  onEdit: () => void
  onDelete: () => void
  isDeleting: boolean
}

export function ConstructionRecordItem({
  record,
  isOwner,
  onEdit,
  onDelete,
  isDeleting,
}: ConstructionRecordItemProps) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="mb-2">
        <h4 className="font-medium text-stone-900">{record.content}</h4>
      </div>
      <div className="flex gap-4 text-sm text-stone-600">
        <span>施工回数: {record.count}件</span>
        <span>経験年数: {record.yearsOfExperience}年</span>
      </div>
      {isOwner && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onEdit}
            disabled={isDeleting}
            className="rounded border border-stone-300 px-3 py-1 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            編集
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={isDeleting}
            className="rounded border border-red-300 px-3 py-1 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            {isDeleting ? '削除中...' : '削除'}
          </button>
        </div>
      )}
    </div>
  )
}
