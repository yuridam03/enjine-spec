'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AREAS } from '@/lib/constants/areas'
import { JOB_CATEGORIES } from '@/lib/constants/job-categories'
import type { PublicProjectListSort } from '@/lib/public/project-list'

interface ProjectListingFiltersProps {
  currentQuery?: string
  currentArea?: string
  currentCategory?: string
  currentSort: PublicProjectListSort
  basePath: string
}

interface FilterState {
  query: string
  area: string
  category: string
  sort: PublicProjectListSort
}

const defaultState: FilterState = {
  query: '',
  area: '',
  category: '',
  sort: 'newest',
}

function buildParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams()
  const query = filters.query.trim()

  if (query) params.set('q', query)
  if (filters.area) params.set('area', filters.area)
  if (filters.category) params.set('category', filters.category)
  if (filters.sort !== 'newest') params.set('sort', filters.sort)

  return params
}

export function ProjectListingFilters({
  currentQuery,
  currentArea,
  currentCategory,
  currentSort,
  basePath,
}: ProjectListingFiltersProps) {
  const router = useRouter()
  const currentFilters = useMemo<FilterState>(
    () => ({
      query: currentQuery ?? '',
      area: currentArea ?? '',
      category: currentCategory ?? '',
      sort: currentSort,
    }),
    [currentArea, currentCategory, currentQuery, currentSort],
  )
  const [filters, setFilters] = useState<FilterState>({
    query: currentQuery ?? '',
    area: currentArea ?? '',
    category: currentCategory ?? '',
    sort: currentSort,
  })

  useEffect(() => {
    setFilters(currentFilters)
  }, [currentFilters])

  const activeFilters = useMemo(() => {
    const items: Array<{ key: keyof FilterState; label: string }> = []
    if (currentFilters.query.trim()) items.push({ key: 'query', label: `案件名: ${currentFilters.query.trim()}` })
    if (currentFilters.area) items.push({ key: 'area', label: `エリア: ${currentFilters.area}` })
    if (currentFilters.category) items.push({ key: 'category', label: `職種: ${currentFilters.category}` })
    if (currentFilters.sort === 'oldest') items.push({ key: 'sort', label: '並び順: 古い順' })
    return items
  }, [currentFilters])

  function pushWith(nextFilters: FilterState) {
    const params = buildParams(nextFilters)
    const qs = params.toString()
    router.push(qs ? `${basePath}?${qs}` : basePath)
  }

  function handleChange<K extends keyof FilterState>(key: K, value: FilterState[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    pushWith(filters)
  }

  function handleClear() {
    setFilters(defaultState)
    router.push(basePath)
  }

  function handleRemove(key: keyof FilterState) {
    const nextFilters: FilterState = {
      ...currentFilters,
      [key]: defaultState[key],
    }
    setFilters(nextFilters)
    pushWith(nextFilters)
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
          <div>
            <label htmlFor="project-query" className="mb-1 block text-xs font-medium text-stone-600">
              案件名キーワード
            </label>
            <input
              id="project-query"
              type="text"
              value={filters.query}
              onChange={(event) => handleChange('query', event.target.value)}
              placeholder="例: 電気工事、改修工事"
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            />
          </div>

          <div>
            <label htmlFor="project-area" className="mb-1 block text-xs font-medium text-stone-600">
              エリア
            </label>
            <select
              id="project-area"
              value={filters.area}
              onChange={(event) => handleChange('area', event.target.value)}
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="">全エリア</option>
              {AREAS.map((area) => (
                <option key={area.value} value={area.value}>
                  {area.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="project-category" className="mb-1 block text-xs font-medium text-stone-600">
              職種
            </label>
            <select
              id="project-category"
              value={filters.category}
              onChange={(event) => handleChange('category', event.target.value)}
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="">全職種</option>
              {JOB_CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="project-sort" className="mb-1 block text-xs font-medium text-stone-600">
              並び替え
            </label>
            <select
              id="project-sort"
              value={filters.sort}
              onChange={(event) => handleChange('sort', event.target.value as PublicProjectListSort)}
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="newest">新着順</option>
              <option value="oldest">古い順</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
          >
            条件を反映
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            すべてクリア
          </button>
        </div>
      </form>

      {activeFilters.length > 0 && (
        <div className="mt-4 border-t border-stone-100 pt-4">
          <p className="text-xs font-medium text-stone-500">選択中の条件</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {activeFilters.map((filter) => (
              <button
                key={filter.label}
                type="button"
                onClick={() => handleRemove(filter.key)}
                className="inline-flex items-center rounded-full bg-brand-primary-light px-3 py-1 text-xs font-medium text-brand-primary hover:bg-red-100"
              >
                {filter.label} ×
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
