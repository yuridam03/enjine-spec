'use client'

import { useState } from 'react'
import { BADGE_CONFIGS, BADGE_DISPLAY_ORDER } from '@/lib/badges/config'
import { RECEIVING_INTEREST_OPTIONS } from '@/lib/companies/receiving-interest'
import {
  DEFAULT_COMPANY_SEARCH_FILTERS,
  hasMeaningfulCompanyFilters,
  type CompanySearchFilterValues,
} from '@/lib/search/query-state'
import type { BadgeType } from '@/types/domain'

interface SearchFiltersProps {
  initialValues?: Partial<CompanySearchFilterValues>
  onSearch: (filters: CompanySearchFilterValues) => void
}

export function SearchFilters({ initialValues, onSearch }: SearchFiltersProps) {
  const [filters, setFilters] = useState<CompanySearchFilterValues>({
    ...DEFAULT_COMPANY_SEARCH_FILTERS,
    ...initialValues,
  })
  const [isExpanded, setIsExpanded] = useState(hasMeaningfulCompanyFilters(initialValues))

  function handleChange(field: keyof CompanySearchFilterValues, value: string | boolean) {
    setFilters((prev) => ({ ...prev, [field]: value }))
  }

  function handleBadgeTypeToggle(badgeType: BadgeType) {
    setFilters((prev) => {
      const current = prev.badgeTypes
      const next = current.includes(badgeType)
        ? current.filter((bt) => bt !== badgeType)
        : [...current, badgeType]
      return {
        ...prev,
        badgeTypes: next,
        verifiedOnly: next.length > 0 ? false : prev.verifiedOnly,
      }
    })
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    onSearch(filters)
  }

  function handleReset() {
    setFilters(DEFAULT_COMPANY_SEARCH_FILTERS)
    onSearch(DEFAULT_COMPANY_SEARCH_FILTERS)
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
              <label htmlFor="sf-jobCategory" className="block text-xs font-medium text-stone-600 mb-1">
                職種
              </label>
              <input
                id="sf-jobCategory"
                type="text"
                placeholder="例: 大工"
                value={filters.jobCategory}
                onChange={(e) => handleChange('jobCategory', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label htmlFor="sf-qualifications" className="block text-xs font-medium text-stone-600 mb-1">
                資格（カンマ区切り）
              </label>
              <input
                id="sf-qualifications"
                type="text"
                placeholder="例: 一級建築士,電気工事士"
                value={filters.qualifications}
                onChange={(e) => handleChange('qualifications', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label htmlFor="sf-location" className="block text-xs font-medium text-stone-600 mb-1">
                所在地
              </label>
              <input
                id="sf-location"
                type="text"
                placeholder="例: 東京都"
                value={filters.location}
                onChange={(e) => handleChange('location', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label htmlFor="sf-receivingInterest" className="block text-xs font-medium text-stone-600 mb-1">
                受注意欲
              </label>
              <select
                id="sf-receivingInterest"
                value={filters.receivingInterest}
                onChange={(e) => handleChange('receivingInterest', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              >
                <option value="">すべて</option>
                {RECEIVING_INTEREST_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sf-constructionContent" className="block text-xs font-medium text-stone-600 mb-1">
                施工実績（内容）
              </label>
              <input
                id="sf-constructionContent"
                type="text"
                placeholder="例: 木造住宅"
                value={filters.constructionContent}
                onChange={(e) => handleChange('constructionContent', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label htmlFor="sf-availableFrom" className="block text-xs font-medium text-stone-600 mb-1">
                対応可能日程（開始）
              </label>
              <input
                id="sf-availableFrom"
                type="date"
                value={filters.availableFrom}
                onChange={(e) => {
                  const nextAvailableFrom = e.target.value
                  setFilters((prev) => ({
                    ...prev,
                    availableFrom: nextAvailableFrom,
                    availableTo: nextAvailableFrom ? prev.availableTo : '',
                  }))
                }}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div>
              <label htmlFor="sf-availableTo" className="block text-xs font-medium text-stone-600 mb-1">
                対応可能日程（終了）
              </label>
              <input
                id="sf-availableTo"
                type="date"
                disabled={!filters.availableFrom}
                value={filters.availableTo}
                onChange={(e) => handleChange('availableTo', e.target.value)}
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400 focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>
          </div>

          {/* Verified-only filter */}
          <div className="mt-3 flex flex-wrap gap-4">
            <label className="flex items-center gap-1.5 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={filters.verifiedOnly}
                disabled={filters.badgeTypes.length > 0}
                onChange={(e) => handleChange('verifiedOnly', e.target.checked)}
                className="rounded border-stone-300 text-brand-primary focus:ring-brand-primary"
              />
              認証済み企業のみ
            </label>
          </div>

          {/* Badge type filters */}
          <div className="mt-2">
            <span className="block text-xs font-medium text-stone-600 mb-1.5">認証バッジ</span>
            <div className="flex flex-wrap gap-3">
              {BADGE_DISPLAY_ORDER.map((badgeType) => {
                const config = BADGE_CONFIGS[badgeType]
                const isChecked = filters.badgeTypes.includes(badgeType)
                return (
                  <label key={badgeType} className="flex items-center gap-1.5 text-sm text-stone-700">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleBadgeTypeToggle(badgeType)}
                      className="rounded border-stone-300 text-brand-primary focus:ring-brand-primary"
                    />
                    <span style={{ color: config.colors.icon }}>●</span>
                    {config.label}
                  </label>
                )
              })}
            </div>
            {filters.badgeTypes.length > 0 && (
              <p className="mt-2 text-xs text-stone-500">
                詳細バッジ検索中は、認証済みフィルタを自動で OFF にしています。
              </p>
            )}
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
