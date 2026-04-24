'use client'

import { useState } from 'react'
import {
  DEFAULT_PROJECT_SEARCH_FILTERS,
  hasMeaningfulProjectSearchFilters,
  type ProjectSearchFilterValues as SearchFilterValues,
} from '@/lib/projects/search'

export type { SearchFilterValues }

interface ProjectSearchFilterProps {
  initialValues?: Partial<SearchFilterValues>
  onSearch: (filters: SearchFilterValues) => void
}

export function ProjectSearchFilter({ initialValues, onSearch }: ProjectSearchFilterProps) {
  const [filters, setFilters] = useState<SearchFilterValues>({
    ...DEFAULT_PROJECT_SEARCH_FILTERS,
    ...initialValues,
  })
  const [isExpanded, setIsExpanded] = useState(hasMeaningfulProjectSearchFilters(initialValues))

  function handleChange(field: keyof SearchFilterValues, value: string | boolean) {
    setFilters((prev) => ({ ...prev, [field]: value }))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    onSearch(filters)
  }

  function handleReset() {
    setFilters(DEFAULT_PROJECT_SEARCH_FILTERS)
    onSearch(DEFAULT_PROJECT_SEARCH_FILTERS)
  }

  return (
    <div className="rounded-lg border border-stone-200 bg-white">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-stone-700"
      >
        <span>検索条件</span>
        <span className="text-stone-400">{isExpanded ? '▲' : '▼'}</span>
      </button>

      {isExpanded && (
        <form onSubmit={handleSubmit} className="border-t border-stone-100 px-4 pb-4 pt-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="jobCategory" className="block text-xs font-medium text-stone-600 mb-1">職種</label>
              <input
                id="jobCategory"
                type="text"
                placeholder="例: 大工"
                value={filters.jobCategory}
                onChange={(e) => handleChange('jobCategory', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label htmlFor="location" className="block text-xs font-medium text-stone-600 mb-1">エリア</label>
              <input
                id="location"
                type="text"
                placeholder="例: 東京都"
                value={filters.location}
                onChange={(e) => handleChange('location', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-sm text-stone-700">
                <input
                  type="checkbox"
                  checked={filters.verifiedOnly}
                  onChange={(e) => handleChange('verifiedOnly', e.target.checked)}
                  className="rounded border-stone-300 text-brand-primary focus:ring-brand-primary"
                />
                認証済み企業のみ
              </label>
              <p className="mt-1 text-xs text-stone-500">
                既定では認証済みの案件だけを表示します。
              </p>
            </div>

            <div>
              <label htmlFor="compensationMin" className="block text-xs font-medium text-stone-600 mb-1">報酬（下限）</label>
              <input
                id="compensationMin"
                type="number"
                placeholder="例: 15000"
                value={filters.compensationMin}
                onChange={(e) => handleChange('compensationMin', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label htmlFor="compensationMax" className="block text-xs font-medium text-stone-600 mb-1">報酬（上限）</label>
              <input
                id="compensationMax"
                type="number"
                placeholder="例: 30000"
                value={filters.compensationMax}
                onChange={(e) => handleChange('compensationMax', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label htmlFor="dateFrom" className="block text-xs font-medium text-stone-600 mb-1">作業期間（開始）</label>
              <input
                id="dateFrom"
                type="date"
                value={filters.dateFrom}
                onChange={(e) => handleChange('dateFrom', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label htmlFor="dateTo" className="block text-xs font-medium text-stone-600 mb-1">作業期間（終了）</label>
              <input
                id="dateTo"
                type="date"
                value={filters.dateTo}
                onChange={(e) => handleChange('dateTo', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-md bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
            >
              検索
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              リセット
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
