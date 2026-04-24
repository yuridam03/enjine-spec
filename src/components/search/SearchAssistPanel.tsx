'use client'

export interface ActiveSearchFilter {
  key: string
  label: string
}

interface SearchAssistPanelProps {
  activeFilters: ActiveSearchFilter[]
  onClearAll: () => void
}

export function SearchAssistPanel({
  activeFilters,
  onClearAll,
}: SearchAssistPanelProps) {
  if (activeFilters.length === 0) {
    return (
      <section className="rounded-2xl border border-brand-primary/15 bg-brand-primary-light/40 p-4">
        <h2 className="text-sm font-semibold text-stone-900">最初の絞り込み</h2>
        <div className="mt-2 space-y-2 text-sm text-stone-600">
          <p>職種・所在地・受注意欲の3つから始めると候補を狭めやすいです。</p>
          <p>既定では認証済みの企業だけを表示しています。未認証も含める時だけ検索条件を開いて切り替えてください。</p>
        </div>
      </section>
    )
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-stone-900">絞り込み中</h2>
          <p className="mt-1 text-sm text-stone-500">条件を微調整しながら候補を絞り込めます。</p>
        </div>
        <button
          type="button"
          onClick={onClearAll}
          className="rounded-full border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
        >
          すべて解除
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {activeFilters.map((filter) => (
          <span
            key={filter.key}
            className="rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-700"
          >
            {filter.label}
          </span>
        ))}
      </div>
    </section>
  )
}
