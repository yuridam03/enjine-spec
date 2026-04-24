import { filterSafeDisplayValues, getSafeDisplayText } from '@/lib/render-guards'

interface ParsedCategory {
  raw: string
  parent: string
  chip: string
}

export interface ProjectCardCategorySummary {
  primaryLabel: string | null
  secondaryLabels: string[]
  overflowCount: number
}

function parseCategory(rawValue: string): ParsedCategory | null {
  const safeValue = getSafeDisplayText(rawValue)
  if (!safeValue) return null

  const segments = safeValue
    .split('_')
    .map((segment) => segment.trim())
    .filter(Boolean)

  if (segments.length === 0) return null

  const parent = segments[0]
  const tail = [...segments].reverse().find((segment) => segment !== parent) ?? parent

  return {
    raw: safeValue,
    parent,
    chip: tail,
  }
}

export function summarizeProjectCardCategories(
  categories: Array<string | null | undefined>,
): ProjectCardCategorySummary {
  const safeCategories = filterSafeDisplayValues(categories)
  const parsedCategories = safeCategories
    .map((category) => parseCategory(category))
    .filter((category): category is ParsedCategory => category !== null)

  if (parsedCategories.length === 0) {
    return {
      primaryLabel: null,
      secondaryLabels: [],
      overflowCount: 0,
    }
  }

  const parentCounts = new Map<string, number>()
  for (const category of parsedCategories) {
    parentCounts.set(category.parent, (parentCounts.get(category.parent) ?? 0) + 1)
  }

  const primaryLabel = [...parentCounts.entries()].sort((left, right) => {
    if (right[1] !== left[1]) return right[1] - left[1]
    return parsedCategories.findIndex((category) => category.parent === left[0]) -
      parsedCategories.findIndex((category) => category.parent === right[0])
  })[0]?.[0] ?? parsedCategories[0].parent

  const secondaryLabels: string[] = []
  const seen = new Set<string>([primaryLabel])
  for (const category of parsedCategories) {
    if (secondaryLabels.length >= 2) break
    if (seen.has(category.chip)) continue
    seen.add(category.chip)
    secondaryLabels.push(category.chip)
  }

  const displayCount = (primaryLabel ? 1 : 0) + secondaryLabels.length
  const overflowCount = Math.max(parsedCategories.length - displayCount, 0)

  return {
    primaryLabel,
    secondaryLabels,
    overflowCount,
  }
}
