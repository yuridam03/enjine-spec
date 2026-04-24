'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AREA_GROUPS } from '@/lib/constants/areas'
import { JOB_CATEGORIES } from '@/lib/constants/job-categories'
import type { PublicCompanyListSort, PublicCompanyPhotoFilter } from '@/lib/public/company-list'

interface CompanyListingFiltersProps {
  currentQuery?: string
  currentAreas: string[]
  currentCategory?: string
  currentSort: PublicCompanyListSort
  currentPhotoFilter?: PublicCompanyPhotoFilter
  basePath: string
}

interface FilterState {
  query: string
  areas: string[]
  category: string
  sort: PublicCompanyListSort
  photos: '' | PublicCompanyPhotoFilter
}

const defaultState: FilterState = {
  query: '',
  areas: [],
  category: '',
  sort: 'rating',
  photos: '',
}

function buildParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams()
  const query = filters.query.trim()

  if (query) params.set('q', query)
  for (const area of filters.areas) {
    params.append('area', area)
  }
  if (filters.category) params.set('category', filters.category)
  if (filters.sort !== 'rating') params.set('sort', filters.sort)
  if (filters.photos) params.set('photos', filters.photos)

  return params
}

function getAreaSummary(areas: string[]): string {
  if (areas.length === 0) return '複数選択'
  if (areas.length <= 2) return areas.join('、')
  return `${areas[0]}、${areas[1]} ほか${areas.length - 2}件`
}

export function CompanyListingFilters({
  currentQuery,
  currentAreas,
  currentCategory,
  currentSort,
  currentPhotoFilter,
  basePath,
}: CompanyListingFiltersProps) {
  const router = useRouter()
  const currentFilters = useMemo<FilterState>(
    () => ({
      query: currentQuery ?? '',
      areas: currentAreas,
      category: currentCategory ?? '',
      sort: currentSort,
      photos: currentPhotoFilter ?? '',
    }),
    [currentAreas, currentCategory, currentPhotoFilter, currentQuery, currentSort],
  )
  const [filters, setFilters] = useState<FilterState>(currentFilters)

  useEffect(() => {
    setFilters(currentFilters)
  }, [currentFilters])

  function pushWith(nextFilters: FilterState) {
    const params = buildParams(nextFilters)
    const qs = params.toString()
    router.push(qs ? `${basePath}?${qs}` : basePath)
  }

  function handleChange<K extends keyof FilterState>(key: K, value: FilterState[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  function toggleArea(area: string) {
    setFilters((prev) => {
      const nextAreas = prev.areas.includes(area)
        ? prev.areas.filter((item) => item !== area)
        : [...prev.areas, area]

      return { ...prev, areas: nextAreas }
    })
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    pushWith(filters)
  }

  function handleClear() {
    setFilters(defaultState)
    router.push(basePath)
  }

  function handleRemoveQuery() {
    const nextFilters = { ...currentFilters, query: '' }
    setFilters(nextFilters)
    pushWith(nextFilters)
  }

  function handleRemoveArea(area: string) {
    const nextFilters = {
      ...currentFilters,
      areas: currentFilters.areas.filter((item) => item !== area),
    }
    setFilters(nextFilters)
    pushWith(nextFilters)
  }

  function handleRemoveCategory() {
    const nextFilters = { ...currentFilters, category: '' }
    setFilters(nextFilters)
    pushWith(nextFilters)
  }

  function handleRemoveSort() {
    const nextFilters = { ...currentFilters, sort: defaultState.sort }
    setFilters(nextFilters)
    pushWith(nextFilters)
  }

  function handleRemovePhotos() {
    const nextFilters = { ...currentFilters, photos: '' as const }
    setFilters(nextFilters)
    pushWith(nextFilters)
  }

  function handleClearAreas() {
    const nextFilters = { ...filters, areas: [] }
    setFilters(nextFilters)
  }

  const activeFilters: Array<{ id: string; label: string; onRemove: () => void }> = []

  if (currentFilters.query.trim()) {
    activeFilters.push({
      id: `query:${currentFilters.query}`,
      label: `企業名: ${currentFilters.query.trim()}`,
      onRemove: () => handleRemoveQuery(),
    })
  }

  for (const area of currentFilters.areas) {
    activeFilters.push({
      id: `area:${area}`,
      label: `エリア: ${area}`,
      onRemove: () => handleRemoveArea(area),
    })
  }

  if (currentFilters.category) {
    activeFilters.push({
      id: `category:${currentFilters.category}`,
      label: `職種: ${currentFilters.category}`,
      onRemove: () => handleRemoveCategory(),
    })
  }

  if (currentFilters.sort === 'updated') {
    activeFilters.push({
      id: 'sort:updated',
      label: '並び順: 更新が新しい順',
      onRemove: () => handleRemoveSort(),
    })
  }

  if (currentFilters.photos === 'with') {
    activeFilters.push({
      id: 'photos:with',
      label: '写真: あり',
      onRemove: () => handleRemovePhotos(),
    })
  }

  if (currentFilters.photos === 'without') {
    activeFilters.push({
      id: 'photos:without',
      label: '写真: なし',
      onRemove: () => handleRemovePhotos(),
    })
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
          <div>
            <label htmlFor="company-query" className="mb-1 block text-xs font-medium text-stone-600">
              企業名キーワード
            </label>
            <input
              id="company-query"
              type="text"
              value={filters.query}
              onChange={(event) => handleChange('query', event.target.value)}
              placeholder="例: 建設、工務店"
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            />
          </div>

          <div>
            <label htmlFor="company-category" className="mb-1 block text-xs font-medium text-stone-600">
              職種
            </label>
            <select
              id="company-category"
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
            <label htmlFor="company-sort" className="mb-1 block text-xs font-medium text-stone-600">
              並び替え
            </label>
            <select
              id="company-sort"
              value={filters.sort}
              onChange={(event) => handleChange('sort', event.target.value as PublicCompanyListSort)}
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="rating">評価が高い順</option>
              <option value="updated">更新が新しい順</option>
            </select>
          </div>

          <div>
            <label htmlFor="company-photos" className="mb-1 block text-xs font-medium text-stone-600">
              写真
            </label>
            <select
              id="company-photos"
              value={filters.photos}
              onChange={(event) => handleChange('photos', event.target.value as FilterState['photos'])}
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="">指定なし</option>
              <option value="with">写真あり</option>
              <option value="without">写真なし</option>
            </select>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-stone-600">エリア</span>
            {filters.areas.length > 0 && (
              <button
                type="button"
                onClick={handleClearAreas}
                className="text-xs font-medium text-stone-500 hover:text-stone-700"
              >
                エリアを全解除
              </button>
            )}
          </div>

          <details className="rounded-lg border border-stone-200 bg-stone-50">
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-stone-700">
              エリアを選ぶ: {getAreaSummary(filters.areas)}
            </summary>
            <div className="border-t border-stone-200 bg-white p-4">
              <div className="grid gap-4 xl:grid-cols-2">
                {AREA_GROUPS.map((group) => (
                  <fieldset key={group.label} className="rounded-lg border border-stone-100 p-3">
                    <legend className="px-1 text-xs font-semibold text-stone-500">{group.label}</legend>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {group.areas.map((area) => {
                        const checked = filters.areas.includes(area.value)

                        return (
                          <label
                            key={area.value}
                            className="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-stone-700 hover:bg-stone-50"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleArea(area.value)}
                              className="h-4 w-4 rounded border-stone-300 text-brand-primary focus:ring-brand-primary"
                            />
                            <span>{area.label}</span>
                          </label>
                        )
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
            </div>
          </details>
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
                key={filter.id}
                type="button"
                onClick={filter.onRemove}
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
