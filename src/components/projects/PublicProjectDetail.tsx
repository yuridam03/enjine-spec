'use client'

import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ProjectCaseDetailSection } from '@/components/projects/ProjectCaseDetailSection'
import { CompanyProfile } from './CompanyProfile'
import type { ProjectDetailWithCompanyResponse } from '@/lib/projects/search'

interface PublicProjectDetailProps {
  project: ProjectDetailWithCompanyResponse
  applyButton?: ReactNode
  showBackLink?: boolean
}

export function PublicProjectDetail({
  project,
  applyButton,
  showBackLink = true,
}: PublicProjectDetailProps) {
  const router = useRouter()
  const company = project.company

  return (
    <div className="space-y-6">
      <ProjectCaseDetailSection
        model={{
          title: project.title,
          description: project.description,
          companyName: company?.name ?? null,
          companyLogoUrl: company?.logoUrl ?? null,
          createdAt: project.createdAt,
          recruitmentDeadline: project.recruitmentDeadline,
          requiredJobCategories: project.requiredJobCategories,
          requiredHeadcount: project.requiredHeadcount,
          location: project.location,
          startDate: project.startDate,
          endDate: project.endDate,
          buildingType: project.buildingType,
          constructionScopeNewOrRenovation: project.constructionScopeNewOrRenovation,
          constructionScopePrivateOrPublic: project.constructionScopePrivateOrPublic,
          paymentSchedule: project.paymentSchedule,
          compensation: project.compensation,
          requiredQualifications: project.requiredQualifications,
          requiredExperienceYears: project.requiredExperienceYears,
          attachments: project.attachments,
          jobCategoriesAsBadges: true,
        }}
      />

      {company && <CompanyProfile company={company} variant="postedBy" />}

      {applyButton}

      {showBackLink && (
        <div>
          <button
            type="button"
            onClick={() => router.push('/projects/search')}
            className="text-brand-primary text-sm hover:text-brand-primary"
          >
            ← 案件検索に戻る
          </button>
        </div>
      )}
    </div>
  )
}
