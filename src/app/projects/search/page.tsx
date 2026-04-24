'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { ProjectSearchFilter, type SearchFilterValues } from '@/components/projects/ProjectSearchFilter'
import { SearchProjectCard } from '@/components/projects/SearchProjectCard'
import { LoadMoreButton } from '@/components/ui/LoadMoreButton'
import {
  buildProjectSearchParams,
  canonicalizeProjectSearchParams,
  DEFAULT_PROJECT_SEARCH_FILTERS,
  parseProjectSearchFilterValues,
  type ProjectSearchFilters,
  type ProjectSearchResultResponse,
} from '@/lib/projects/search'

function parseSortFromParams(params: URLSearchParams): ProjectSearchFilters['sort'] {
  const raw = params.get('sort')
  if (raw === 'compensation_desc') return 'compensation_desc'
  if (raw === 'recommended') return 'recommended'
  return 'newest'
}

type ActiveProjectFilter = {
  key:
    | 'jobCategory'
    | 'location'
    | 'compensationMin'
    | 'compensationMax'
    | 'dateRange'
    | 'verifiedOnly'
    | 'sort'
  label: string
}

function ProjectSearchContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [projects, setProjects] = useState<ProjectSearchResultResponse[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const canonicalParams = useMemo(
    () => canonicalizeProjectSearchParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  )
  const canonicalQuery = canonicalParams.toString()
  const currentQuery = searchParams.toString()
  const sort = parseSortFromParams(canonicalParams)
  const filterValues = parseProjectSearchFilterValues(canonicalParams)

  useEffect(() => {
    if (canonicalQuery === currentQuery) {
      return
    }

    router.replace(canonicalQuery ? `/projects/search?${canonicalQuery}` : '/projects/search')
  }, [canonicalQuery, currentQuery, router])

  const fetchProjects = useCallback(
    async (cursor?: string) => {
      if (cursor) {
        setIsLoadingMore(true)
      } else {
        setIsLoading(true)
      }

      try {
        const params = new URLSearchParams(canonicalQuery)
        if (cursor) {
          params.set('cursor', cursor)
        } else {
          params.delete('cursor')
        }

        const query = params.toString()
        const res = await fetch(query ? `/api/projects/search?${query}` : '/api/projects/search')
        if (!res.ok) {
          let message = '案件一覧の取得に失敗しました。'
          try {
            const errBody = (await res.json()) as { error?: string }
            if (res.status === 401) {
              message = 'ログインが必要です。再度ログインしてからお試しください。'
            } else if (res.status === 403) {
              message =
                '電話認証などの登録手続きが完了していないため、案件一覧を取得できませんでした。'
            } else if (errBody?.error) {
              message = `案件一覧の取得に失敗しました（${errBody.error}）`
            }
          } catch {
            if (res.status === 401) {
              message = 'ログインが必要です。再度ログインしてからお試しください。'
            } else if (res.status === 403) {
              message =
                '電話認証などの登録手続きが完了していないため、案件一覧を取得できませんでした。'
            }
          }

          if (!cursor) {
            setFetchError(message)
            setProjects([])
            setNextCursor(null)
            setTotalCount(0)
          } else {
            setFetchError(`続きの案件を読み込めませんでした。${message}`)
          }
          return
        }

        const data = await res.json()
        setFetchError(null)

        if (cursor) {
          setProjects((prev) => [...prev, ...data.projects])
        } else {
          setProjects(data.projects)
        }
        setNextCursor(data.nextCursor)
        setTotalCount(data.totalCount)
      } finally {
        setIsLoading(false)
        setIsLoadingMore(false)
      }
    },
    [canonicalQuery],
  )

  useEffect(() => {
    fetchProjects()
  }, [fetchProjects])

  function pushWithFilters(filters: SearchFilterValues, nextSort: ProjectSearchFilters['sort'] = sort) {
    const params = buildProjectSearchParams(filters, { sort: nextSort })
    const query = params.toString()
    router.push(query ? `/projects/search?${query}` : '/projects/search')
  }

  function handleSearch(filters: SearchFilterValues) {
    pushWithFilters(filters)
  }

  function handleSortChange(newSort: string) {
    const nextSort = parseSortFromParams(new URLSearchParams({ sort: newSort }))
    const params = buildProjectSearchParams(filterValues, { sort: nextSort })
    const query = params.toString()
    router.push(query ? `/projects/search?${query}` : '/projects/search')
  }

  function handleRemoveFilter(key: ActiveProjectFilter['key']) {
    const nextFilters = { ...filterValues }
    let nextSort: ProjectSearchFilters['sort'] = sort

    switch (key) {
      case 'jobCategory':
        nextFilters.jobCategory = ''
        break
      case 'location':
        nextFilters.location = ''
        break
      case 'compensationMin':
        nextFilters.compensationMin = ''
        break
      case 'compensationMax':
        nextFilters.compensationMax = ''
        break
      case 'dateRange':
        nextFilters.dateFrom = ''
        nextFilters.dateTo = ''
        break
      case 'verifiedOnly':
        nextFilters.verifiedOnly = true
        break
      case 'sort':
        nextSort = 'newest'
        break
    }

    const params = buildProjectSearchParams(nextFilters, {
      sort: nextSort,
    })
    const query = params.toString()
    router.push(query ? `/projects/search?${query}` : '/projects/search')
  }

  function handleClearAllFilters() {
    router.push('/projects/search')
  }

  const activeFilters = useMemo<ActiveProjectFilter[]>(() => {
    const filters: ActiveProjectFilter[] = []

    if (filterValues.jobCategory) {
      filters.push({ key: 'jobCategory', label: `職種: ${filterValues.jobCategory}` })
    }
    if (filterValues.location) {
      filters.push({ key: 'location', label: `エリア: ${filterValues.location}` })
    }
    if (filterValues.compensationMin) {
      filters.push({ key: 'compensationMin', label: `報酬下限: ${filterValues.compensationMin}円` })
    }
    if (filterValues.compensationMax) {
      filters.push({ key: 'compensationMax', label: `報酬上限: ${filterValues.compensationMax}円` })
    }
    if (filterValues.dateFrom || filterValues.dateTo) {
      filters.push({
        key: 'dateRange',
        label: `期間: ${filterValues.dateFrom || '指定なし'}〜${filterValues.dateTo || '指定なし'}`,
      })
    }
    if (!filterValues.verifiedOnly) {
      filters.push({ key: 'verifiedOnly', label: '未認証企業も含む' })
    }
    if (sort === 'compensation_desc') {
      filters.push({ key: 'sort', label: '並び順: 報酬順' })
    }
    if (sort === 'recommended') {
      filters.push({ key: 'sort', label: '並び順: おすすめ順' })
    }

    return filters
  }, [filterValues, sort])

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="font-serif text-xl font-bold text-stone-900">案件を探す</h1>
        <p className="text-sm text-stone-600">
          条件を切り替えながら、認証済み企業の案件を安全側から探せます。
        </p>
      </div>

      <ProjectSearchFilter
        key={canonicalQuery}
        initialValues={filterValues}
        onSearch={handleSearch}
      />

      {fetchError && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          {fetchError}
        </div>
      )}

      {activeFilters.length > 0 && (
        <div className="rounded-lg border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-stone-500">適用中の条件</p>
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="text-xs font-medium text-brand-primary hover:text-brand-primary-hover"
            >
              すべて解除
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {activeFilters.map((filter) => (
              <button
                key={filter.label}
                type="button"
                onClick={() => handleRemoveFilter(filter.key)}
                className="inline-flex items-center rounded-full bg-brand-primary-light px-3 py-1 text-xs font-medium text-brand-primary hover:bg-red-100"
              >
                {filter.label} ×
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-stone-600">
            {isLoading ? '検索中...' : `${totalCount}件の案件`}
          </p>
          <p className="text-xs text-stone-500">
            {filterValues.verifiedOnly
              ? '既定では認証済み企業の案件だけを表示しています。'
              : '未認証企業の案件も含めて表示しています。'}
          </p>
        </div>
        <select
          value={sort}
          onChange={(e) => handleSortChange(e.target.value)}
          className="rounded-md border border-stone-300 px-2 py-1 text-sm focus:border-brand-primary focus:outline-none"
        >
          <option value="newest">新着順</option>
          <option value="compensation_desc">報酬順</option>
          <option value="recommended">おすすめ順</option>
        </select>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-sm text-stone-500">読み込み中...</div>
      ) : fetchError && projects.length === 0 ? null : projects.length === 0 ? (
        <div className="py-12 text-center text-sm text-stone-500">
          条件に一致する案件が見つかりませんでした
        </div>
      ) : (
        <div className="space-y-3">
          {projects.map((project) => (
            <SearchProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}

      {nextCursor && !isLoading && (
        <LoadMoreButton
          onClick={() => fetchProjects(nextCursor)}
          isLoading={isLoadingMore}
        />
      )}
    </div>
  )
}

export default function ProjectSearchPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <Suspense fallback={<div className="py-12 text-center text-sm text-stone-500">読み込み中...</div>}>
        <ProjectSearchContent />
      </Suspense>
    </div>
  )
}
