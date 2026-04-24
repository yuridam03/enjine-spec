import { JOB_CATEGORIES } from '@/lib/constants/job-categories'
import { groupBusinessCategoryLabels } from '@/lib/companies/business-categories'

export const CONSTRUCTION_NEW_OR_RENOVATION_VALUES = ['new_building', 'renovation'] as const
export type ConstructionNewOrRenovation = (typeof CONSTRUCTION_NEW_OR_RENOVATION_VALUES)[number]

export const CONSTRUCTION_PRIVATE_OR_PUBLIC_VALUES = ['private', 'public'] as const
export type ConstructionPrivateOrPublic = (typeof CONSTRUCTION_PRIVATE_OR_PUBLIC_VALUES)[number]

const NEW_OR_RENO_LABEL: Record<ConstructionNewOrRenovation, string> = {
  new_building: '新築',
  renovation: '改修',
}

const PRIVATE_OR_PUBLIC_LABEL: Record<ConstructionPrivateOrPublic, string> = {
  private: '民間',
  public: '公共',
}

export function formatConstructionNewOrRenovation(value: string | null | undefined): string {
  if (!value) return '未設定'
  if (value === 'new_building' || value === 'renovation') return NEW_OR_RENO_LABEL[value]
  return value
}

export function formatConstructionPrivateOrPublic(value: string | null | undefined): string {
  if (!value) return '未設定'
  if (value === 'private' || value === 'public') return PRIVATE_OR_PUBLIC_LABEL[value]
  return value
}

export function formatProjectJobCategoriesLine(codes: string[]): string {
  if (!codes.length) return '未設定'
  const labels = codes.map((code) => {
    const found = JOB_CATEGORIES.find((c) => c.value === code)
    return found?.label ?? code
  })
  return labels.join('、')
}

export function formatBusinessCategoriesForCompany(
  largeCodes: string[] | null | undefined,
  smallCodes: string[] | null | undefined,
): string {
  const groups = groupBusinessCategoryLabels(largeCodes, smallCodes)
  if (groups.length === 0) return '未設定'
  return groups
    .map((g) => (g.children.length > 0 ? `${g.label}（${g.children.join('、')}）` : g.label))
    .join('、')
}

export function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr || dateStr === '1970-01-01') return '未設定'
  return dateStr.slice(0, 10).replace(/-/g, '/')
}

export function formatWorkPeriodLine(startDate: string, endDate: string): string {
  if (!startDate || startDate === '1970-01-01') return '未設定'
  return `${formatDisplayDate(startDate)} 〜 ${formatDisplayDate(endDate)}`
}

export function isValidConstructionNewOrRenovation(
  v: unknown,
): v is ConstructionNewOrRenovation | null {
  return v === null || v === undefined || v === '' || v === 'new_building' || v === 'renovation'
}

export function isValidConstructionPrivateOrPublic(
  v: unknown,
): v is ConstructionPrivateOrPublic | null {
  return v === null || v === undefined || v === '' || v === 'private' || v === 'public'
}
