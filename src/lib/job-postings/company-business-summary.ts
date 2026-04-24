import { groupBusinessCategoryLabels } from '@/lib/companies/business-categories'

interface CompanyBusinessSummarySource {
  businessCategoryLargeCodes?: string[] | null
  businessCategorySmallCodes?: string[] | null
  specialties?: string | null
  strengths?: string | null
}

function buildBusinessCategorySummary(source: CompanyBusinessSummarySource): string | null {
  const groups = groupBusinessCategoryLabels(
    source.businessCategoryLargeCodes,
    source.businessCategorySmallCodes
  )

  if (groups.length === 0) return null

  const labels = groups.map((group) => {
    if (group.children.length === 0) return group.label
    return `${group.label}（${group.children.join('、')}）`
  })

  return `対応業種: ${labels.join(' / ')}`
}

export function buildCompanyBusinessSummary(source: CompanyBusinessSummarySource): string {
  const sections = [
    buildBusinessCategorySummary(source),
    source.specialties?.trim() ? `得意分野: ${source.specialties.trim()}` : null,
    source.strengths?.trim() ? `強み・こだわり: ${source.strengths.trim()}` : null,
  ].filter((value): value is string => value != null && value.length > 0)

  return sections.join('\n')
}
