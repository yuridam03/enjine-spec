import type { PublicProjectData } from '@/lib/public/project'
import { ProjectCaseDetailSection } from '@/components/projects/ProjectCaseDetailSection'
import { CompanyProfile } from '@/components/projects/CompanyProfile'
import type { CompanyProfileResponse } from '@/lib/projects/search'
import { formatBusinessCategoriesForCompany } from '@/lib/projects/detail-display'

interface ProjectPageContentProps {
  project: PublicProjectData
}

export function ProjectPageContent({ project }: ProjectPageContentProps) {
  const company = project.company

  const companyForProfile: CompanyProfileResponse = {
    id: company.id,
    name: company.name,
    address: company.address,
    strengths: company.strengths,
    specialties: company.specialties,
    logoUrl: company.logo_url,
    photoUrls: company.photo_urls ?? [],
    averageRating: company.average_rating,
    identityVerificationStatus: company.identity_verification_status,
    antiSocialCheckStatus: company.anti_social_check_status,
    antiSocialCheckExpiresAt: company.anti_social_check_expires_at,
    referralBadge: company.referral_badge,
    businessCategoriesLine: formatBusinessCategoriesForCompany(
      company.business_category_large_codes,
      company.business_category_small_codes,
    ),
    websiteUrl: company.website_url ?? null,
    serviceAreaLine: (company.service_area_prefectures ?? []).join('、'),
  }

  return (
    <div className="space-y-6">
      <ProjectCaseDetailSection
        model={{
          title: project.title,
          description: project.description,
          companyName: company.name,
          companyLogoUrl: company.logo_url,
          createdAt: project.created_at,
          recruitmentDeadline: project.recruitment_deadline,
          requiredJobCategories: project.required_job_categories ?? [],
          requiredHeadcount: project.required_headcount,
          location: project.location,
          startDate: project.start_date,
          endDate: project.end_date,
          buildingType: project.building_type,
          constructionScopeNewOrRenovation: project.construction_scope_new_or_renovation,
          constructionScopePrivateOrPublic: project.construction_scope_private_or_public,
          paymentSchedule: project.payment_schedule,
          compensation: project.compensation,
          requiredQualifications: project.required_qualifications ?? [],
          requiredExperienceYears: project.required_experience_years,
          attachments: project.attachments,
          jobCategoriesAsBadges: true,
        }}
      />

      <CompanyProfile company={companyForProfile} variant="postedBy" />

      {/* CTA */}
      <div className="bg-brand-primary-light space-y-3 rounded-lg p-6 text-center">
        <p className="text-sm text-stone-700">この案件の詳細情報やメッセージ送信機能をご利用いただけます</p>
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a
            href={`/auth/register?redirect=/projects/${encodeURIComponent(project.id)}/apply`}
            className="bg-brand-primary hover:bg-brand-primary-hover inline-block rounded-md px-6 py-2.5 text-sm font-semibold text-white"
          >
            この案件にメッセージを送る
          </a>
          <a
            href="/auth/register"
            className="border-brand-primary text-brand-primary hover:bg-brand-primary-light inline-block rounded-md border px-6 py-2.5 text-sm font-semibold"
          >
            無料で会員登録
          </a>
        </div>
      </div>
    </div>
  )
}
