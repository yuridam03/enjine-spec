'use client'

interface LoadMoreButtonProps {
  onClick: () => void
  isLoading?: boolean
}

export function LoadMoreButton({ onClick, isLoading = false }: LoadMoreButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={isLoading}
      className="w-full rounded-lg border border-stone-300 bg-white px-4 py-3 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isLoading ? '読み込み中...' : 'もっと見る'}
    </button>
  )
}
