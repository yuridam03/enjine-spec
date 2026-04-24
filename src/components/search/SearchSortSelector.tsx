'use client'

import { useId } from 'react'

interface SearchSortSelectorProps {
  value: string
  onChange: (sort: string) => void
}

export function SearchSortSelector({ value, onChange }: SearchSortSelectorProps) {
  const selectId = useId()

  return (
    <label htmlFor={selectId} className="flex items-center gap-2 text-sm font-medium text-stone-600">
      <span>並び順</span>
      <select
        id={selectId}
        aria-label="並び順"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-700 focus:border-brand-primary focus:outline-none"
      >
        <option value="receiving_interest">受注意欲が高い順</option>
        <option value="rating">評価が高い順</option>
        <option value="newest">新着順</option>
      </select>
    </label>
  )
}
