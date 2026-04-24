import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { projectDetailToResponse } from '@/lib/projects/search'
import { ProjectDetail } from '@/components/projects/ProjectDetail'
import { PublicProjectDetail } from '@/components/projects/PublicProjectDetail'
import { ApplyButton } from '@/components/applications/ApplyButton'
import { ReviewPrompt } from '@/components/reviews/ReviewPrompt'
import { PublicPageWrapper } from '@/components/public/PublicPageWrapper'
import { ProjectPageContent } from '@/components/public/ProjectPageContent'
import { fetchPublicProject } from '@/lib/public/project'
import { getBaseUrl } from '@/lib/seo/company'
import { buildProjectMetadata, buildProjectJsonLd } from '@/lib/seo/project'
import { serializeJsonLdForScript } from '@/lib/render-guards'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ id: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  if (!isValidPrefixedId(id, 'prj')) {
    return { title: '案件が見つかりません | 建設円陣' }
  }

  const project = await fetchPublicProject(id)
  if (!project) {
    return { title: '案件が見つかりません | 建設円陣' }
  }
  const baseUrl = getBaseUrl()
  return buildProjectMetadata(project, baseUrl)
}

export default async function ProjectDetailPage({ params, searchParams }: PageProps) {
  const user = await getCurrentUser()
  const { id } = await params
  const rawSearchParams = searchParams ? await searchParams : {}
  const notice =
    typeof rawSearchParams.notice === 'string' ? rawSearchParams.notice : null

  if (!isValidPrefixedId(id, 'prj')) {
    notFound()
  }

  // --- Unauthenticated: public SEO view ---
  if (!user || !user.phone_verified) {
    const project = await fetchPublicProject(id)
    if (!project) {
      notFound()
    }

    const baseUrl = getBaseUrl()
    const jsonLd = buildProjectJsonLd(project, baseUrl)
    const jsonLdScript = serializeJsonLdForScript(jsonLd)

    return (
      <PublicPageWrapper>
        <ProjectPageContent project={project} />
        {/* JSON-LD for SEO */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript }} />
      </PublicPageWrapper>
    )
  }

  // --- Authenticated: existing behavior ---
  const supabase = createAdminClient()
  const { data: project, error } = await supabase
    .from('projects')
    .select(
      '*, company:companies(id, name, address, strengths, specialties, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, anti_social_check_expires_at, referral_badge, business_category_large_codes, business_category_small_codes, website_url, service_area_prefectures)',
    )
    .eq('id', id)
    .single()

  if (error || !project) {
    notFound()
  }

  const isOwnProject = !!(user.company_id && user.company_id === project.company_id)

  // Own company: show management UI (all statuses)
  if (isOwnProject) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-6">
        <ProjectDetail
          detail={projectDetailToResponse(project as Record<string, unknown>)}
          notice={notice}
        />
        <ReviewPrompt projectId={id} projectStatus={project.status} />
      </div>
    )
  }

  // Other company / no company: published or closed projects（公開中かつ一時停止中は非表示）
  if (project.status !== 'published' && project.status !== 'closed') {
    notFound()
  }
  if (project.status === 'published' && (project as { listing_paused?: boolean }).listing_paused) {
    notFound()
  }

  // Fetch company status and application status for ApplyButton
  let companyStatus: string | null = null
  let applicationStatus: string | null = null

  if (user.company_id) {
    const { data: company } = await supabase
      .from('companies')
      .select('status')
      .eq('id', user.company_id)
      .single()
    companyStatus = company?.status ?? null

    const { data: application } = await supabase
      .from('applications')
      .select('status')
      .eq('project_id', id)
      .eq('applicant_company_id', user.company_id)
      .maybeSingle()
    applicationStatus = application?.status ?? null
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <PublicProjectDetail
        project={projectDetailToResponse(project as Record<string, unknown>)}
        applyButton={
          <ApplyButton
            projectId={id}
            companyId={user.company_id ?? ''}
            isOwnProject={isOwnProject}
            companyStatus={companyStatus}
            existingApplicationStatus={applicationStatus}
          />
        }
      />
      <ReviewPrompt projectId={id} projectStatus={project.status} />
    </div>
  )
}

export function generateStaticParams() {
  return []
}
