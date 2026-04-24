'use client'

import { useRouter } from 'next/navigation'
import { AREAS } from '@/lib/constants/areas'
import { JOB_CATEGORIES } from '@/lib/constants/job-categories'

interface ListingFiltersProps {
  currentArea?: string
  currentCategory?: string
  basePath: string
}

export function ListingFilters({ currentArea, currentCategory, basePath }: ListingFiltersProps) {
  const router = useRouter()

  function handleFilterChange(key: string, value: string) {
    const params = new URLSearchParams()
    if (key === 'area' && value) {
      params.set('area', value)
    } else if (currentArea && key !== 'area') {
      params.set('area', currentArea)
    }
    if (key === 'category' && value) {
      params.set('category', value)
    } else if (currentCategory && key !== 'category') {
      params.set('category', currentCategory)
    }
    // Reset page to 1 on filter change
    const qs = params.toString()
    router.push(qs ? `${basePath}?${qs}` : basePath)
  }

  function handleClear() {
    router.push(basePath)
  }

  const hasFilters = currentArea || currentCategory

  return (
    <div className="flex flex-wrap items-center gap-3">
      <select
        value={currentArea ?? ''}
        onChange={(e) => handleFilterChange('area', e.target.value)}
        className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
        aria-label="エリアフィルタ"
      >
        <option value="">全エリア</option>
        {AREAS.map((area) => (
          <option key={area.value} value={area.value}>
            {area.label}
          </option>
        ))}
      </select>

      <select
        value={currentCategory ?? ''}
        onChange={(e) => handleFilterChange('category', e.target.value)}
        className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
        aria-label="職種フィルタ"
      >
        <option value="">全職種</option>
        {JOB_CATEGORIES.map((cat) => (
          <option key={cat.value} value={cat.value}>
            {cat.label}
          </option>
        ))}
      </select>

      {hasFilters && (
        <button
          onClick={handleClear}
          className="rounded-md px-3 py-2 text-sm text-stone-600 hover:bg-stone-100"
        >
          クリア
        </button>
      )}
    </div>
  )
}
