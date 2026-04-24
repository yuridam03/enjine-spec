'use client'

interface CompanySelectionStepProps {
  onSelectJoin: () => void
  onSelectNew: () => void
}

export function CompanySelectionStep({
  onSelectJoin,
  onSelectNew,
}: CompanySelectionStepProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-center text-lg font-bold text-stone-900">
        企業の設定
      </h2>
      <p className="text-center text-sm text-stone-600">
        既存の企業に参加するか、新しい企業を登録してください
      </p>

      <div className="space-y-3">
        <button
          onClick={onSelectJoin}
          className="flex w-full items-center gap-4 rounded-lg border-2 border-stone-200 p-4 text-left transition-colors hover:border-brand-primary hover:bg-brand-primary-light"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-primary-light">
            <svg
              className="h-6 w-6 text-brand-primary"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
              />
            </svg>
          </div>
          <div>
            <p className="font-semibold text-stone-900">既存企業に参加</p>
            <p className="text-sm text-stone-500">
              招待コードを入力して企業に参加します
            </p>
          </div>
        </button>

        <button
          onClick={onSelectNew}
          className="flex w-full items-center gap-4 rounded-lg border-2 border-stone-200 p-4 text-left transition-colors hover:border-green-400 hover:bg-green-50"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-green-100">
            <svg
              className="h-6 w-6 text-green-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
              />
            </svg>
          </div>
          <div>
            <p className="font-semibold text-stone-900">新規企業登録</p>
            <p className="text-sm text-stone-500">
              新しく企業を登録します（管理者になります）
            </p>
          </div>
        </button>
      </div>
    </div>
  )
}
