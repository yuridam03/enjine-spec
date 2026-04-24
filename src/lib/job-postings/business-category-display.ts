import { groupBusinessCategoryLabels } from '@/lib/companies/business-categories'

interface JobPostingBusinessCategorySource {
  businessCategoryLargeCodes?: string[] | null
  businessCategorySmallCodes?: string[] | null
}

export function getJobPostingBusinessCategoryGroups(source: JobPostingBusinessCategorySource) {
  return groupBusinessCategoryLabels(source.businessCategoryLargeCodes, source.businessCategorySmallCodes)
}

export function hasJobPostingBusinessCategoryRegistration(source: JobPostingBusinessCategorySource): boolean {
  return getJobPostingBusinessCategoryGroups(source).length > 0
}
